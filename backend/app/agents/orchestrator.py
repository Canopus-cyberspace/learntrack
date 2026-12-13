"""资源生成 Orchestrator：调度 Worker + Reviewer"""

from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from typing import AsyncGenerator, AsyncIterator

from anyio import CancelScope

from app.agents.reviewer_agent import review_content
from app.agents.workers import WORKER_LABELS, run_worker
from app.core.config import settings
from app.core.database import async_session
from app.core.llm import get_llm_client
from app.models.models import Resource
from app.services.knowledge_service import knowledge_service
from app.services.video_service import generate_tutor_video, wrap_video_answer


async def _generate_and_save(
    rtype: str,
    topic: str,
    session_id: str,
    student_id: str,
    course: str,
    hits: list[dict],
) -> dict:
    """每类资源使用独立 DB 会话，避免并行写入同一 AsyncSession"""
    client = get_llm_client()
    rid = str(uuid.uuid4())
    label = WORKER_LABELS.get(rtype, rtype)
    sources: list[str] = []
    review_meta: dict = {}

    if rtype == "video":
        context = knowledge_service.format_context(hits)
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
        label, content = await run_worker(
            rtype, topic, course=course, context=knowledge_service.format_context(hits[:2])
        )
        reviewed, sources, review_meta = review_content(content, hits)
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


async def _retrieve(topic: str, course: str) -> list[dict]:
    if not settings.ENABLE_KNOWLEDGE_RAG:
        return []
    return await asyncio.to_thread(knowledge_service.search, topic, top_k=3, course=course)


@asynccontextmanager
async def _batch(
    types: list[str], topic: str, session_id: str, student_id: str, course: str
) -> AsyncIterator[list[asyncio.Task[dict]]]:
    """Own every task until the response finishes, fails or disconnects."""
    hits = await _retrieve(topic, course)
    tasks = []
    try:
        for rtype in types:
            tasks.append(asyncio.create_task(
                _generate_and_save(rtype, topic, session_id, student_id, course, hits),
                name=f"resource:{rtype}",
            ))
        yield tasks
    finally:
        for task in tasks:
            if not task.done():
                task.cancel()
        # SSE disconnects cancel the surrounding AnyIO scope as well.
        with CancelScope(shield=True):
            await asyncio.gather(*tasks, return_exceptions=True)


async def generate_resources(
    types: list[str], topic: str, session_id: str, student_id: str, course: str,
    parallel: bool = True,
) -> list[dict]:
    if not parallel:
        hits = await _retrieve(topic, course)
        return [
            await _generate_and_save(t, topic, session_id, student_id, course, hits)
            for t in types
        ]
    async with _batch(types, topic, session_id, student_id, course) as tasks:
        return await asyncio.gather(*tasks)


async def stream_generate_events(
    types: list[str], topic: str, session_id: str, student_id: str, course: str,
) -> AsyncGenerator[dict, None]:
    for rtype in types:
        yield {
            "type": "agent_start",
            "agent": rtype,
            "label": WORKER_LABELS.get(rtype, rtype),
        }

    async with _batch(types, topic, session_id, student_id, course) as tasks:
        if any(t != "video" for t in types):
            yield {"type": "agent_start", "agent": "review", "label": "Reviewer 审阅"}
        for finished in asyncio.as_completed(tasks):
            item = await finished
            yield {
                "type": "resource_done",
                "resource_id": item["id"],
                "resource_type": item["type"],
                "content": item["content"],
                "agent": item["type"],
                "sources": item.get("sources", []),
                "review_warning": item.get("review_warning"),
            }

    yield {"type": "done"}
