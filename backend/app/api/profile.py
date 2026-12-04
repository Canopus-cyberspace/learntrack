import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.database import get_db
from app.core.session_guard import require_session
from app.models.models import Profile

router = APIRouter()

PROFILE_DIMENSIONS = [
    "knowledge_base",
    "cognitive_style",
    "error_patterns",
    "learning_goal",
    "learning_progress",
    "interest_direction",
]


class ProfileUpdate(BaseModel):
    knowledge_base: str = ""
    cognitive_style: str = ""
    error_patterns: str = ""
    learning_goal: str = ""
    learning_progress: str = ""
    interest_direction: str = ""


@router.get("/{session_id}")
async def get_profile(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(Profile).where(Profile.session_id == session_id, Profile.student_id == student_id)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        # A newly-created course session legitimately has no accumulated profile yet.
        # Return the same stable shape as an existing profile so overview/profile pages
        # can render a truthful empty state instead of reporting a backend failure.
        return {
            "session_id": session_id,
            "completeness": 0,
            "dimensions": {key: "" for key in PROFILE_DIMENSIONS},
            "full_profile": {},
        }

    return {
        "session_id": session_id,
        "completeness": profile.completeness,
        "dimensions": {
            "knowledge_base": profile.knowledge_base,
            "cognitive_style": profile.cognitive_style,
            "error_patterns": profile.error_patterns,
            "learning_goal": profile.learning_goal,
            "learning_progress": profile.learning_progress,
            "interest_direction": profile.interest_direction,
        },
        "full_profile": profile.full_profile or {},
    }


@router.put("/{session_id}")
async def update_profile(
    session_id: str,
    body: ProfileUpdate,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(Profile).where(Profile.session_id == session_id, Profile.student_id == student_id)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        profile = Profile(
            id=str(uuid.uuid4()),
            session_id=session_id,
            student_id=student_id,
        )
        db.add(profile)

    for field in PROFILE_DIMENSIONS:
        setattr(profile, field, getattr(body, field))

    filled = sum(1 for field in PROFILE_DIMENSIONS if getattr(profile, field, "").strip())
    profile.completeness = round(filled / len(PROFILE_DIMENSIONS), 2)
    fp = dict(profile.full_profile or {})
    fp.update(body.model_dump())
    profile.full_profile = fp
    await db.commit()

    return {"ok": True, "completeness": profile.completeness}
