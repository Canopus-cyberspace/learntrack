import asyncio
import json
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.agents.chat_supervisor import WORKER_INTENT_MAP, handle_intent, route_intent
from app.agents.profile_agent import PROFILE_KEYS, completeness, extract_profile
from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.core.datetime_util import to_api_iso
from app.core.multimodal import qwen_multimodal_client
from app.core.rich_format import RICH_WIDGET_HINT
from app.core.session_guard import require_session
from app.core.llm import get_llm_client
from app.models.models import ChatAttachment, ChatMessage, Evaluation, LearningPath, Profile, Resource, Session, TutorMessage
from app.safety.content_filter import filter_user_input
from app.services.attachment_service import attachment_service, attachment_to_dict
from app.services.knowledge_service import knowledge_service

router = APIRouter()
logger = logging.getLogger(__name__)


def _resolve_course(course: str) -> str:
    c = (course or settings.DEFAULT_COURSE).strip()
    return c or settings.DEFAULT_COURSE


async def _session_course(db: AsyncSession, session_id: str, student_id: str) -> str:
    result = await db.execute(
        select(Session).where(Session.id == session_id, Session.student_id == student_id)
    )
    row = result.scalar_one_or_none()
    if row and getattr(row, "course", None):
        return row.course
    return settings.DEFAULT_COURSE


class CreateSessionRequest(BaseModel):
    title: str = Field(default="新对话", max_length=200)
    course: str = Field(default="", max_length=100)


class ChatRequest(BaseModel):
    session_id: str
    message: str = Field(min_length=1, max_length=4000)


class MultimodalChatRequest(BaseModel):
    session_id: str
    message: str = Field(default="", max_length=4000)
    attachment_ids: list[str] = Field(default_factory=list, max_length=8)


async def _load_profile_context(db: AsyncSession, session_id: str, student_id: str) -> tuple[Profile | None, dict]:
    prof_result = await db.execute(
        select(Profile).where(Profile.session_id == session_id, Profile.student_id == student_id)
    )
    profile_row = prof_result.scalar_one_or_none()
    current_profile = (
        {k: getattr(profile_row, k, "") or "" for k in PROFILE_KEYS}
        if profile_row
        else {k: "" for k in PROFILE_KEYS}
    )
    if profile_row and isinstance(profile_row.full_profile, dict):
        current_profile.update(
            {k: v for k, v in profile_row.full_profile.items() if k not in PROFILE_KEYS or not current_profile.get(k)}
        )
    return profile_row, current_profile


async def _persist_profile(
    db: AsyncSession,
    profile_row: Profile | None,
    session_id: str,
    student_id: str,
    message: str,
    current_profile: dict,
    recent_user: list[str],
) -> bool:
    try:
        updated = await extract_profile(message, current_profile, recent_user)
        if not profile_row:
            profile_row = Profile(
                id=str(uuid.uuid4()),
                session_id=session_id,
                student_id=student_id,
                full_profile={k: "" for k in PROFILE_KEYS},
            )
            db.add(profile_row)
        for k in PROFILE_KEYS:
            setattr(profile_row, k, updated.get(k, ""))
        fp = dict(profile_row.full_profile or {})
        fp.update(updated)
        profile_row.full_profile = fp
        profile_row.completeness = completeness(updated)
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("profile update failed for session %s: %s", session_id, exc)
        return False


async def _chat_event_stream(
    req: ChatRequest,
    db: AsyncSession,
    student_id: str,
):
    """逐 token 产出 SSE 事件；worker 类意图仍整段生成后分块推送。"""
    ok, err = filter_user_input(req.message)
    if not ok:
        yield {"type": "token", "content": err}
        yield {"type": "done", "profile_updated": False, "intent": "blocked", "agent": "safety"}
        return

    try:
        await require_session(db, req.session_id, student_id)
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, str) else "会话无效，请刷新页面"
        yield {"type": "token", "content": detail}
        yield {"type": "done", "profile_updated": False, "intent": "error", "agent": "session"}
        return

    user_msg = ChatMessage(
        id=str(uuid.uuid4()),
        session_id=req.session_id,
        student_id=student_id,
        role="user",
        content=req.message,
    )
    db.add(user_msg)
    await db.commit()

    profile_row, current_profile = await _load_profile_context(db, req.session_id, student_id)
    course = await _session_course(db, req.session_id, student_id)
    rag_context = ""
    if settings.ENABLE_KNOWLEDGE_RAG:
        rag_context = await asyncio.to_thread(
            knowledge_service.build_context, req.message, top_k=3, course=course
        )

    routing = await route_intent(req.message, current_profile)
    intent = routing.get("intent", "chat")
    params = routing.get("params") or {}
    meta: dict = {"intent": intent, "agent": intent, "reason": routing.get("reason", "")}

    parts: list[str] = []
    blocking = intent in WORKER_INTENT_MAP or intent == "plan_path"

    if intent in WORKER_INTENT_MAP:
        if not settings.ENABLE_RESOURCE_GENERATION:
            parts = ["资源生成功能当前已关闭，请到设置中启用或联系管理员。"]
            meta["agent"] = "disabled"
        else:
            reply, agent_label = await handle_intent(
                intent, req.message, params, current_profile, rag_context, course=course
            )
            parts = [reply]
            meta["agent"] = agent_label
    elif intent == "plan_path":
        if not settings.ENABLE_PATH_PLANNING:
            parts = ["学习路径规划功能当前已关闭，请前往「学习路径」页查看说明。"]
            meta["agent"] = "disabled"
        else:
            reply, agent_label = await handle_intent(
                intent, req.message, params, current_profile, rag_context, course=course
            )
            parts = [reply]
            meta["agent"] = agent_label
    else:
        client = get_llm_client()
        if intent == "tutor":
            system = "你是辅导教师，引导式答疑，结合教材回答。" + RICH_WIDGET_HINT
            if rag_context:
                system += f"\n\n参考资料：\n{rag_context}"
        elif intent == "build_profile":
            system = "你是学径助手，通过对话了解学生学习基础、目标与薄弱点，语气友好。" + RICH_WIDGET_HINT
        else:
            system = "你是学径助手，友好、专业，帮助学生个性化学习。" + RICH_WIDGET_HINT
            if rag_context:
                system += f"\n\n参考教材片段：\n{rag_context}"
        try:
            async for token in client.chat_stream(req.message, system=system):
                parts.append(token)
                yield {"type": "token", "content": token}
        except Exception as exc:  # noqa: BLE001
            yield {"type": "error", "message": f"对话模型调用失败：{exc}"}
            return
        meta["agent"] = intent

    full_reply = "".join(parts)
    if blocking:
        for chunk in _chunk_text(full_reply, size=8):
            yield {"type": "token", "content": chunk}

    assistant_msg = ChatMessage(
        id=str(uuid.uuid4()),
        session_id=req.session_id,
        student_id=student_id,
        role="assistant",
        content=full_reply,
    )
    db.add(assistant_msg)

    hist_result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == req.session_id, ChatMessage.student_id == student_id)
        .order_by(ChatMessage.created_at.desc())
        .limit(8)
    )
    recent_user = [
        m.content for m in reversed(hist_result.scalars().all()) if m.role == "user"
    ][-6:]
    profile_updated = await _persist_profile(
        db, profile_row, req.session_id, student_id, req.message, current_profile, recent_user
    )
    await db.commit()
    yield {"type": "done", "profile_updated": profile_updated, **meta}


async def _run_chat(
    req: ChatRequest,
    db: AsyncSession,
    student_id: str,
) -> tuple[str, bool, dict]:
    parts: list[str] = []
    profile_updated = False
    meta: dict = {"intent": "chat", "agent": "chat"}
    async for event in _chat_event_stream(req, db, student_id):
        if event.get("type") == "token":
            parts.append(event.get("content", ""))
        elif event.get("type") == "done":
            profile_updated = bool(event.get("profile_updated"))
            meta = {k: v for k, v in event.items() if k != "type"}
        elif event.get("type") == "error":
            raise HTTPException(502, event.get("message") or "对话模型调用失败")
    return "".join(parts), profile_updated, meta


@router.post("/session")
async def create_session(
    req: CreateSessionRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    session = Session(
        id=str(uuid.uuid4()),
        student_id=student_id,
        title=req.title,
        course=_resolve_course(req.course),
    )
    profile = Profile(
        id=str(uuid.uuid4()),
        session_id=session.id,
        student_id=student_id,
        full_profile={k: "" for k in PROFILE_KEYS},
    )
    db.add(session)
    db.add(profile)
    await db.commit()
    return {"session_id": session.id, "title": session.title, "course": session.course}


@router.get("/sessions")
async def list_sessions(
    course: str | None = None,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    stmt = select(Session).where(Session.student_id == student_id)
    if course:
        stmt = stmt.where(Session.course == _resolve_course(course))
    stmt = stmt.order_by(Session.created_at.desc())
    result = await db.execute(stmt)
    sessions = result.scalars().all()
    return {
        "sessions": [
            {
                "session_id": s.id,
                "title": s.title,
                "course": getattr(s, "course", None) or settings.DEFAULT_COURSE,
                "created_at": to_api_iso(s.created_at),
            }
            for s in sessions
        ]
    }


@router.delete("/session/{session_id}")
async def delete_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    for model in (ChatMessage, ChatAttachment, Profile, Resource, LearningPath, Evaluation, TutorMessage):
        await db.execute(
            delete(model).where(model.session_id == session_id, model.student_id == student_id)
        )
    await db.execute(delete(Session).where(Session.id == session_id, Session.student_id == student_id))
    await db.commit()
    return {"ok": True}


@router.get("/history/{session_id}")
async def get_chat_history(
    session_id: str,
    limit: int = 80,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id, ChatMessage.student_id == student_id)
        .order_by(ChatMessage.created_at.asc())
        .limit(min(limit, 200))
    )
    messages = result.scalars().all()
    attachments_by_message = await attachment_service.list_for_messages(
        db,
        message_ids=[m.id for m in messages],
        session_id=session_id,
        student_id=student_id,
    )
    return {
        "messages": [
            {
                "role": m.role,
                "content": m.content,
                "attachments": attachments_by_message.get(m.id, []),
                "created_at": to_api_iso(m.created_at),
            }
            for m in messages
        ]
    }


@router.post("/send")
async def chat_send(
    req: ChatRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    """鸿蒙/移动端同步对话（非 SSE）"""
    reply, profile_updated, meta = await _run_chat(req, db, student_id)
    return {"reply": reply, "profile_updated": profile_updated, **meta}


@router.post("/stream")
async def chat_stream(
    req: ChatRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    async def event_generator():
        async for event in _chat_event_stream(req, db, student_id):
            yield {
                "event": "message",
                "data": json.dumps(event, ensure_ascii=False),
            }

    return EventSourceResponse(event_generator())


@router.post("/multimodal/stream")
async def chat_multimodal_stream(
    req: MultimodalChatRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    async def event_generator():
        message = req.message.strip() or "请分析这些附件，并给出学习建议。"
        ok, err = filter_user_input(message)
        if not ok:
            yield {"event": "message", "data": json.dumps({"type": "token", "content": err}, ensure_ascii=False)}
            yield {"event": "message", "data": json.dumps({"type": "done", "agent": "safety"}, ensure_ascii=False)}
            return

        try:
            await require_session(db, req.session_id, student_id)
            attachments = await attachment_service.list_by_ids(
                db,
                attachment_ids=req.attachment_ids,
                session_id=req.session_id,
                student_id=student_id,
            )
            if len(attachments) != len(req.attachment_ids):
                raise HTTPException(404, "部分附件不存在或不属于当前会话")
        except HTTPException as exc:
            yield {
                "event": "message",
                "data": json.dumps({"type": "token", "content": str(exc.detail)}, ensure_ascii=False),
            }
            yield {"event": "message", "data": json.dumps({"type": "done", "agent": "session"}, ensure_ascii=False)}
            return

        user_msg = ChatMessage(
            id=str(uuid.uuid4()),
            session_id=req.session_id,
            student_id=student_id,
            role="user",
            content=message,
        )
        db.add(user_msg)
        await db.commit()
        await attachment_service.attach_to_message(db, attachments=attachments, message_id=user_msg.id)

        attachment_dicts = [attachment_to_dict(a) for a in attachments]
        yield {
            "event": "message",
            "data": json.dumps(
                {"type": "attachment_status", "attachments": attachment_dicts},
                ensure_ascii=False,
            ),
        }

        profile_row, current_profile = await _load_profile_context(db, req.session_id, student_id)
        session_course = await _session_course(db, req.session_id, student_id)
        course_context = (
            knowledge_service.build_context(message, top_k=3, course=session_course)
            if settings.ENABLE_KNOWLEDGE_RAG
            else ""
        )
        session_context, sources = knowledge_service.build_session_context(message, session_id=req.session_id, top_k=4)

        image_paths = []
        for a in attachments:
            if a.kind == "image":
                try:
                    image_paths.append((attachment_service.resolve_path(a), a.mime_type))
                except ValueError:
                    continue

        system = "你是学径多模态学习助手。结合学生画像、课程资料、附件内容进行个性化辅导。" + RICH_WIDGET_HINT
        if current_profile:
            system += f"\n\n当前学生画像：{json.dumps(current_profile, ensure_ascii=False)}"
        if course_context:
            system += f"\n\n课程知识库片段：\n{course_context}"
        if session_context:
            system += f"\n\n本次上传文档片段：\n{session_context}"

        prompt = message
        if attachments:
            prompt += "\n\n附件：" + "；".join(f"{a.file_name}({a.kind}, {a.status})" for a in attachments)

        parts: list[str] = []
        try:
            async for token in qwen_multimodal_client.chat_stream(
                message=prompt,
                system=system,
                image_paths=image_paths,
            ):
                parts.append(token)
                yield {
                    "event": "message",
                    "data": json.dumps({"type": "token", "content": token}, ensure_ascii=False),
                }
        except Exception as exc:  # noqa: BLE001
            yield {
                "event": "message",
                "data": json.dumps({"type": "error", "message": f"多模态模型调用失败：{exc}"}, ensure_ascii=False),
            }
            return

        full_reply = "".join(parts)
        assistant_msg = ChatMessage(
            id=str(uuid.uuid4()),
            session_id=req.session_id,
            student_id=student_id,
            role="assistant",
            content=full_reply,
        )
        db.add(assistant_msg)

        hist_result = await db.execute(
            select(ChatMessage)
            .where(ChatMessage.session_id == req.session_id, ChatMessage.student_id == student_id)
            .order_by(ChatMessage.created_at.desc())
            .limit(8)
        )
        recent_user = [
            m.content for m in reversed(hist_result.scalars().all()) if m.role == "user"
        ][-6:]
        profile_updated = await _persist_profile(
            db, profile_row, req.session_id, student_id, message, current_profile, recent_user
        )
        await db.commit()

        if sources:
            yield {
                "event": "message",
                "data": json.dumps({"type": "sources", "sources": sources}, ensure_ascii=False),
            }
        yield {
            "event": "message",
            "data": json.dumps(
                {
                    "type": "done",
                    "profile_updated": profile_updated,
                    "agent": "qwen-vl" if image_paths else "qwen-rag",
                    "intent": "multimodal",
                    "attachments": attachment_dicts,
                },
                ensure_ascii=False,
            ),
        }

    return EventSourceResponse(event_generator())


def _chunk_text(text: str, size: int = 8):
    for i in range(0, len(text), size):
        yield text[i : i + size]
