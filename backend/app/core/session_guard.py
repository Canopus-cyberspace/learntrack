"""会话归属校验 — 防止跨用户读写 session 数据"""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import Session


async def require_session(db: AsyncSession, session_id: str, student_id: str) -> Session:
    result = await db.execute(
        select(Session).where(Session.id == session_id, Session.student_id == student_id)
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="会话不存在或无权访问")
    return row
