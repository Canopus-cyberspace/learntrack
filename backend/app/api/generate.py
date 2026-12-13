import json
from collections import Counter
from contextlib import aclosing

from anyio import CancelScope
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.agents.orchestrator import generate_resources, stream_generate_events
from app.agents.workers import WORKER_LABELS
from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.core.datetime_util import to_api_iso
from app.core.session_guard import require_session
from app.models.models import Resource

router = APIRouter()

RESOURCE_TYPES = dict(WORKER_LABELS)


class GenerateRequest(BaseModel):
    session_id: str
    topic: str = Field(min_length=1, max_length=200)
    types: list[str] = Field(min_length=1, max_length=6)


def _validate_types(types: list[str]) -> None:
    if len(set(types)) != len(types):
        raise HTTPException(400, "资源类型不能重复")
    invalid = [t for t in types if t not in RESOURCE_TYPES]
    if invalid:
        raise HTTPException(400, f"不支持的资源类型: {invalid}")


@router.get("/types")
async def list_types():
    return {"types": [{"id": k, "label": v} for k, v in RESOURCE_TYPES.items()]}


@router.get("/list/{session_id}")
async def list_resources(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    result = await db.execute(
        select(Resource)
        .where(Resource.session_id == session_id, Resource.student_id == student_id)
        .order_by(Resource.created_at.desc())
    )
    items = result.scalars().all()
    return {
        "resources": [
            {
                "id": r.id,
                "type": r.type,
                "topic": r.topic,
                "preview": (r.content or "")[:120],
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in items
        ]
    }


@router.get("/{resource_id}")
async def get_resource(
    resource_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    result = await db.execute(
        select(Resource).where(Resource.id == resource_id, Resource.student_id == student_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "资源不存在")
    return {
        "id": item.id,
        "type": item.type,
        "topic": item.topic,
        "content": item.content,
        "metadata": item.metadata_json or {},
    }


@router.get("/evidence/{session_id}")
async def get_generation_evidence(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(Resource)
        .where(Resource.session_id == session_id, Resource.student_id == student_id)
        .order_by(Resource.created_at.desc())
    )
    items = list(result.scalars().all())
    counts = Counter(r.type for r in items)
    reviewed = [r for r in items if (r.metadata_json or {}).get("reviewer")]
    overlaps = [
        float((r.metadata_json or {}).get("review_overlap"))
        for r in reviewed
        if (r.metadata_json or {}).get("review_overlap") is not None
    ]
    warnings = [
        (r.metadata_json or {}).get("review_warning")
        for r in reviewed
        if (r.metadata_json or {}).get("review_warning")
    ]
    timeline = []
    for r in reversed(items[:12]):
        meta = r.metadata_json or {}
        timeline.append(
            {
                "resource_id": r.id,
                "type": r.type,
                "topic": r.topic,
                "worker": meta.get("worker", WORKER_LABELS.get(r.type, r.type)),
                "agent": meta.get("agent", r.type),
                "reviewer": meta.get("reviewer", ""),
                "review_overlap": meta.get("review_overlap"),
                "review_warning": meta.get("review_warning"),
                "sources": meta.get("sources", []),
                "generated_at": meta.get("generated_at") or to_api_iso(r.created_at),
            }
        )

    return {
        "session_id": session_id,
        "resource_count": len(items),
        "types": dict(counts),
        "pipeline": {
            "orchestrator": "按资源类型并行调度 Worker，并将结果统一落库",
            "workers": [{"id": k, "label": v} for k, v in RESOURCE_TYPES.items()],
            "reviewer": "结合知识库检索结果给出引用、重叠度与审阅提示",
            "path_planner": "学习路径页读取已生成资源并按步骤推送",
        },
        "review": {
            "reviewed_count": len(reviewed),
            "warning_count": len(warnings),
            "avg_overlap": round(sum(overlaps) / len(overlaps), 3) if overlaps else None,
            "latest_warning": warnings[-1] if warnings else "",
        },
        "timeline": timeline,
    }


@router.post("/send")
async def generate_send(
    req: GenerateRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    """鸿蒙/移动端同步资源生成（非 SSE）"""
    if not settings.ENABLE_RESOURCE_GENERATION:
        raise HTTPException(503, "资源生成模块已关闭")
    _validate_types(req.types)
    session = await require_session(db, req.session_id, student_id)
    course = session.course or settings.DEFAULT_COURSE
    resources = await generate_resources(
        req.types, req.topic, req.session_id, student_id, course, parallel=True
    )
    return {"resources": resources}


@router.post("/stream")
async def generate_stream(
    req: GenerateRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_RESOURCE_GENERATION:
        raise HTTPException(503, "资源生成模块已关闭")
    _validate_types(req.types)
    session = await require_session(db, req.session_id, student_id)
    course = session.course or settings.DEFAULT_COURSE

    async def event_generator():
        events = stream_generate_events(req.types, req.topic, req.session_id, student_id, course)
        async with aclosing(events):
            async for event in events:
                yield {"event": "message", "data": json.dumps(event, ensure_ascii=False)}

    return _ResourceStream(event_generator())


class _ResourceStream(EventSourceResponse):
    async def __call__(self, scope, receive, send):
        # Cancellation may arrive while ASGI is sending a yielded chunk,
        # outside the generator. Explicitly close it before returning.
        try:
            await super().__call__(scope, receive, send)
        finally:
            with CancelScope(shield=True):
                await self.body_iterator.aclose()
