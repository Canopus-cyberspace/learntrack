import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.database import get_db
from app.core.session_guard import require_session
from app.models.models import DeviceSyncState

router = APIRouter()

ALLOWED_STATE_KEYS = {"session_id", "current_tab", "path_step", "last_action", "client_updated_at"}


class SyncStateRequest(BaseModel):
    base_revision: int = Field(default=0, ge=0)
    device_id: str = Field(default="", max_length=100)
    state: dict[str, Any]


def serialize_state(row: DeviceSyncState | None) -> dict[str, Any]:
    if row is None:
        return {"revision": 0, "state": {}, "device_id": "", "updated_at": None}
    return {
        "revision": row.revision,
        "state": row.state_data or {},
        "device_id": row.source_device or "",
        "updated_at": row.updated_at.isoformat() if isinstance(row.updated_at, datetime) else None,
    }


@router.get("/state")
async def get_sync_state(
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    result = await db.execute(select(DeviceSyncState).where(DeviceSyncState.student_id == student_id))
    return serialize_state(result.scalar_one_or_none())


@router.put("/state")
async def put_sync_state(
    req: SyncStateRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    unknown_keys = set(req.state) - ALLOWED_STATE_KEYS
    if unknown_keys:
        raise HTTPException(422, f"不支持的续学状态字段：{', '.join(sorted(unknown_keys))}")

    session_id = req.state.get("session_id")
    if session_id:
        await require_session(db, str(session_id), student_id)

    result = await db.execute(select(DeviceSyncState).where(DeviceSyncState.student_id == student_id))
    row = result.scalar_one_or_none()
    server_revision = row.revision if row else 0
    if req.base_revision != server_revision:
        raise HTTPException(
            status_code=409,
            detail={"message": "续学状态已在其他设备更新", "server": serialize_state(row)},
        )

    if row is None:
        row = DeviceSyncState(id=str(uuid.uuid4()), student_id=student_id)
        db.add(row)
    row.state_data = req.state
    row.revision = server_revision + 1
    row.source_device = req.device_id
    await db.commit()
    await db.refresh(row)
    return serialize_state(row)
