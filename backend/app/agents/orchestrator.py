"""资源生成 Orchestrator：调度 Worker + Reviewer"""

from __future__ import annotations

import asyncio
import uuid
from datetime import datetime
from typing import AsyncIterator

from app.agents.reviewer_agent import review_content
from app.agents.workers import WORKER_LABELS, run_worker
from app.core.config import settings
from app.core.database import async_session
from app.core.llm import get_llm_client
from app.models.models import Resource, Session as StudySession
from app.services.knowledge_service import knowledge_service
from app.services.video_service import generate_tutor_video, wrap_video_answer
from sqlalchemy import select


async def _generate_and_save(
    rtype: str,
    topic: str,
    session_id: str,
    student_id: str,
) -> dict:
    """每类资源使用独立 DB 会话，避免并行写入同一 AsyncSession"""
    client = get_llm_client()
    rid = str(uuid.uuid4())
    label = WORKER_LABELS.get(rtype, rtype)
    sources: list[str] = []
    review_meta: dict = {}

    if rtype == "video":
        async with async_session() as db:
            session_result = await db.execute(
                select(StudySession).where(
                    StudySession.id == session_id, StudySession.student_id == student_id
                )
            )
            session_row = session_result.scalar_one_or_none()
        course = getattr(session_row, "course", None) or settings.DEFAULT_COURSE
        context = (
            knowledge_service.build_context(topic, top_k=3, course=course)
            if settings.ENABLE_KNOWLEDGE_RAG
            else ""
        )
        video = await generate_tutor_video(question=topic, course=course, context=context)
        content = wrap_video_answer(video.get("title") or topic[:40], video)
        preview = video.get("summary") or topic
        provider_name = video.get("provider") or client.name
        reviewer_name = ""
        extra_meta = {
            "video_url": video.get("video_url"),
            "video_summary": video.get("summary"),
            "title": video.get("title"),
        }
    else:
        label, content = await run_worker(rtype, topic)
        reviewed, sources, review_meta = await review_content(topic, content)
        content = reviewed
        preview = reviewed[:120]
        provider_name = client.name
        reviewer_name = "reviewer_agent"
        extra_meta = {}

    async with async_session() as db:
        row = Resource(
            id=rid,
            session_id=session_id,
            student_id=student_id,
            type=rtype,
            topic=topic,
            content=content,
            metadata_json={
                "provider": provider_name,
                "agent": rtype,
                "worker": label,
                "reviewer": reviewer_name,
                "sources": sources,
                "review_overlap": review_meta.get("overlap"),
                "review_warning": review_meta.get("warning"),
                "generated_at": datetime.utcnow().isoformat(),
                **extra_meta,
            },
        )
        db.add(row)
        await db.commit()

    return {
        "id": rid,
        "type": rtype,
        "topic": topic,
        "preview": preview,
        "content": content,
        "agent": rtype,
        "label": label,
        "sources": sources,
        "review_warning": review_meta.get("warning"),
    }


async def generate_resources(
    types: list[str],
    topic: str,
    session_id: str,
    student_id: str,
    db=None,
    parallel: bool = True,
) -> list[dict]:
    del db
    if parallel and len(types) > 1:
        return list(
            await asyncio.gather(
                *[_generate_and_save(t, topic, session_id, student_id) for t in types]
            )
        )
    results: list[dict] = []
    for rtype in types:
        results.append(await _generate_and_save(rtype, topic, session_id, student_id))
    return results


async def stream_generate_events(
    types: list[str],
    topic: str,
    session_id: str,
    student_id: str,
    db=None,
) -> AsyncIterator[dict]:
    del db
    for rtype in types:
        yield {
            "type": "agent_start",
            "agent": rtype,
            "label": WORKER_LABELS.get(rtype, rtype),
        }

    if len(types) <= 1:
        for rtype in types:
            yield {
                "type": "agent_start",
                "agent": "review",
                "label": "Reviewer 审阅",
            }
            item = await _generate_and_save(rtype, topic, session_id, student_id)
            yield {
                "type": "resource_done",
                "resource_id": item["id"],
                "resource_type": rtype,
                "content": item["content"],
                "agent": rtype,
                "sources": item.get("sources", []),
                "review_warning": item.get("review_warning"),
            }
    else:
        tasks = {
            rtype: asyncio.create_task(_generate_and_save(rtype, topic, session_id, student_id))
            for rtype in types
        }
        for rtype, task in tasks.items():
            yield {
                "type": "agent_start",
                "agent": "review",
                "label": "Reviewer 审阅",
            }
            item = await task
            yield {
                "type": "resource_done",
                "resource_id": item["id"],
                "resource_type": rtype,
                "content": item["content"],
                "agent": rtype,
                "sources": item.get("sources", []),
                "review_warning": item.get("review_warning"),
            }

    yield {"type": "done"}
