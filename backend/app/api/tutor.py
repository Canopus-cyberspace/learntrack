import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.agents.profile_agent import PROFILE_KEYS
from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.core.llm import get_llm_client
from app.models.models import Profile, Session, TutorMessage
from app.core.session_guard import require_session
from app.safety.content_filter import filter_model_output, filter_user_input
from app.services.knowledge_service import knowledge_service
from app.services.video_service import generate_tutor_video, generate_tutor_video_events, wrap_video_answer
from app.services.visual_tutor_service import (
    generate_visual_explanation_events,
    wrap_visual_answer,
)

router = APIRouter()

TEXT_SOURCES_START = "<!--lt-sources-->"
TEXT_SOURCES_END = "<!--/lt-sources-->"


class TutorRequest(BaseModel):
    session_id: str
    question: str = Field(min_length=1, max_length=2000)


def _build_context_and_sources(question: str, course: str) -> tuple[str, list[dict]]:
    if not settings.ENABLE_KNOWLEDGE_RAG:
        return "", []
    hits = knowledge_service.search(question, top_k=3, course=course)
    parts: list[str] = []
    sources: list[dict] = []
    for index, hit in enumerate(hits, 1):
        location = hit.get("source", "")
        if hit.get("page"):
            location += f" p.{hit['page']}"
        parts.append(f"[{index}] {location} (相关度 {hit.get('score', 0)})\n{hit.get('text', '')}")
        sources.append(
            {
                "source": hit.get("source", ""),
                "title": hit.get("title", ""),
                "page": hit.get("page", 0),
                "score": hit.get("score", 0),
            }
        )
    return "\n\n".join(parts), sources


def _wrap_text_sources(answer: str, sources: list[dict]) -> str:
    if not sources:
        return answer
    payload = json.dumps(sources, ensure_ascii=False)
    return f"{answer}\n\n{TEXT_SOURCES_START}\n{payload}\n{TEXT_SOURCES_END}"


@router.get("/capabilities")
async def tutor_capabilities(_: str = Depends(require_auth)):
    llm_provider = settings.resolve_active_provider()
    llm_ready = llm_provider is not None
    video_provider = settings.resolve_video_provider()
    knowledge = knowledge_service.status()
    return {
        "modes": {
            "text": {"enabled": settings.ENABLE_TUTOR and llm_ready, "provider": llm_provider.value if llm_provider else "unavailable"},
            "visual": {"enabled": settings.ENABLE_TUTOR and llm_ready, "provider": llm_provider.value if llm_provider else "unavailable"},
            "video": {
                "enabled": settings.ENABLE_TUTOR and settings.ENABLE_TUTOR_VIDEO and video_provider != "unavailable",
                "provider": video_provider,
            },
        },
        "knowledge": {
            "enabled": settings.ENABLE_KNOWLEDGE_RAG,
            "ready": bool(knowledge.get("chroma_ready")),
            "chunk_count": knowledge.get("chunk_count", 0),
        },
    }


@router.get("/history/{session_id}")
async def tutor_history(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(TutorMessage)
        .where(TutorMessage.session_id == session_id, TutorMessage.student_id == student_id)
        .order_by(TutorMessage.created_at.desc())
        .limit(20)
    )
    rows = list(reversed(result.scalars().all()))
    return {
        "history": [
            {"question": r.question, "answer": r.answer, "created_at": r.created_at.isoformat() if r.created_at else None}
            for r in rows
        ]
    }


@router.post("/stream")
async def tutor_stream(
    req: TutorRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_TUTOR:
        raise HTTPException(503, "智能辅导模块已关闭")

    ok, err = filter_user_input(req.question)
    if not ok:
        raise HTTPException(400, err)

    session_row = await require_session(db, req.session_id, student_id)
    session_course = getattr(session_row, "course", None) or settings.DEFAULT_COURSE

    client = get_llm_client()
    context, sources = _build_context_and_sources(req.question, session_course)

    prof = await db.execute(
        select(Profile).where(Profile.session_id == req.session_id, Profile.student_id == student_id)
    )
    profile_row = prof.scalar_one_or_none()
    profile_hint = ""
    if profile_row:
        dims = {k: getattr(profile_row, k, "") for k in PROFILE_KEYS}
        profile_hint = f"\n学生画像摘要：{json.dumps(dims, ensure_ascii=False)}"

    system = (
        f"你是《{session_course}》课程的智能辅导教师，回答准确、引导思考。"
        "结合学生薄弱点因材施教。引用教材时请标注来源。"
        "数学公式用 $...$ 或 $$...$$，表格用 Markdown，不要用 HTML 标签。"
    )
    prompt = req.question
    if context:
        prompt = f"参考资料：\n{context}\n{profile_hint}\n\n学生问题：{req.question}"
    elif profile_hint:
        prompt = f"{profile_hint}\n\n学生问题：{req.question}"

    async def event_generator():
        answer_parts: list[str] = []
        try:
            async for token in client.chat_stream(prompt, system=system):
                if not token:
                    continue
                answer_parts.append(token)
                yield {
                    "event": "message",
                    "data": json.dumps({"type": "token", "content": token}, ensure_ascii=False),
                }
            answer = filter_model_output("".join(answer_parts))
            if not answer_parts or answer.startswith("抱歉，暂未生成有效回答"):
                raise RuntimeError("模型未返回有效回答")
            stored_answer = _wrap_text_sources(answer, sources)
            db.add(
                TutorMessage(
                    id=str(uuid.uuid4()),
                    session_id=req.session_id,
                    student_id=student_id,
                    question=req.question,
                    answer=stored_answer,
                )
            )
            await db.commit()
            yield {
                "event": "message",
                "data": json.dumps({"type": "done", "sources": sources}, ensure_ascii=False),
            }
        except Exception as exc:  # noqa: BLE001
            await db.rollback()
            yield {
                "event": "message",
                "data": json.dumps({"type": "error", "message": f"辅导模型调用失败：{exc}"}, ensure_ascii=False),
            }

    return EventSourceResponse(event_generator())


@router.post("/video/stream")
async def tutor_video_stream(
    req: TutorRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_TUTOR or not settings.ENABLE_TUTOR_VIDEO:
        raise HTTPException(503, "视频讲解功能已关闭")

    ok, err = filter_user_input(req.question)
    if not ok:
        raise HTTPException(400, err)

    await require_session(db, req.session_id, student_id)
    sess_result = await db.execute(
        select(Session).where(Session.id == req.session_id, Session.student_id == student_id)
    )
    session_row = sess_result.scalar_one_or_none()
    session_course = (
        getattr(session_row, "course", None) or settings.DEFAULT_COURSE if session_row else settings.DEFAULT_COURSE
    )
    context = (
        knowledge_service.build_context(req.question, top_k=3, course=session_course)
        if settings.ENABLE_KNOWLEDGE_RAG
        else ""
    )

    async def event_generator():
        async for ev in generate_tutor_video_events(req.question, session_course, context):
            if ev.get("type") == "done":
                video_url = ev.get("video_url", "")
                title = ev.get("title", "")
                if video_url:
                    answer = wrap_video_answer(title or req.question[:40], ev)
                    db.add(
                        TutorMessage(
                            id=str(uuid.uuid4()),
                            session_id=req.session_id,
                            student_id=student_id,
                            question=req.question,
                            answer=answer,
                        )
                    )
                    await db.commit()
            yield {
                "event": "message",
                "data": json.dumps(ev, ensure_ascii=False),
            }
            if ev.get("type") == "error":
                return

    return EventSourceResponse(event_generator())


@router.post("/video/generate")
async def tutor_video_generate(
    req: TutorRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_TUTOR or not settings.ENABLE_TUTOR_VIDEO:
        raise HTTPException(503, "视频讲解功能已关闭")

    ok, err = filter_user_input(req.question)
    if not ok:
        raise HTTPException(400, err)

    await require_session(db, req.session_id, student_id)
    sess_result = await db.execute(
        select(Session).where(Session.id == req.session_id, Session.student_id == student_id)
    )
    session_row = sess_result.scalar_one_or_none()
    session_course = (
        getattr(session_row, "course", None) or settings.DEFAULT_COURSE if session_row else settings.DEFAULT_COURSE
    )
    context = (
        knowledge_service.build_context(req.question, top_k=3, course=session_course)
        if settings.ENABLE_KNOWLEDGE_RAG
        else ""
    )

    result = await generate_tutor_video(question=req.question, course=session_course, context=context)
    title = result.get("title") or req.question[:40]
    answer = wrap_video_answer(title, result)
    db.add(
        TutorMessage(
            id=str(uuid.uuid4()),
            session_id=req.session_id,
            student_id=student_id,
            question=req.question,
            answer=answer,
        )
    )
    await db.commit()
    return result


@router.post("/visual/stream")
async def tutor_visual_stream(
    req: TutorRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_TUTOR:
        raise HTTPException(503, "智能辅导模块已关闭")

    ok, err = filter_user_input(req.question)
    if not ok:
        raise HTTPException(400, err)

    await require_session(db, req.session_id, student_id)
    sess_result = await db.execute(
        select(Session).where(Session.id == req.session_id, Session.student_id == student_id)
    )
    session_row = sess_result.scalar_one_or_none()
    session_course = (
        getattr(session_row, "course", None) or settings.DEFAULT_COURSE if session_row else settings.DEFAULT_COURSE
    )
    context = (
        knowledge_service.build_context(req.question, top_k=3, course=session_course)
        if settings.ENABLE_KNOWLEDGE_RAG
        else ""
    )

    async def event_generator():
        async for ev in generate_visual_explanation_events(req.question, session_course, context):
            if ev.get("type") == "done":
                visual = ev.get("visual") or {}
                title = visual.get("title", req.question[:40])
                answer = wrap_visual_answer(title, visual)
                db.add(
                    TutorMessage(
                        id=str(uuid.uuid4()),
                        session_id=req.session_id,
                        student_id=student_id,
                        question=req.question,
                        answer=answer,
                    )
                )
                await db.commit()
            yield {
                "event": "message",
                "data": json.dumps(ev, ensure_ascii=False),
            }
            if ev.get("type") == "error":
                return

    return EventSourceResponse(event_generator())
