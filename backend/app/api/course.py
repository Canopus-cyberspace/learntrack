"""课程学习进度"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.models.models import CourseProgress

router = APIRouter()


class ProgressUpdate(BaseModel):
    session_id: str | None = None
    course: str = Field(default_factory=lambda: settings.DEFAULT_COURSE)
    current_chapter: int = 1
    current_topic: str = ""
    completed_chapters: list[int] = []
    quiz_scores: dict = {}
    mastery: dict | None = None
    weak_points: list[str] | None = None


@router.get("/progress")
async def get_progress(
    session_id: str | None = None,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    q = select(CourseProgress).where(CourseProgress.student_id == student_id)
    if session_id:
        q = q.where(CourseProgress.session_id == session_id)
    q = q.order_by(CourseProgress.updated_at.desc())
    row = (await db.execute(q)).scalar_one_or_none()
    if not row:
        return {
            "course": settings.DEFAULT_COURSE,
            "current_chapter": 1,
            "current_topic": "",
            "completed_chapters": [],
            "quiz_scores": {},
            "mastery": {},
            "weak_points": [],
        }
    return {
        "id": row.id,
        "course": row.course,
        "session_id": row.session_id,
        "current_chapter": row.current_chapter,
        "current_topic": row.current_topic,
        "completed_chapters": row.completed_chapters or [],
        "quiz_scores": row.quiz_scores or {},
        "mastery": row.mastery or {},
        "weak_points": row.weak_points or [],
    }


@router.put("/progress")
async def update_progress(
    data: ProgressUpdate,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    q = select(CourseProgress).where(CourseProgress.student_id == student_id)
    if data.session_id:
        q = q.where(CourseProgress.session_id == data.session_id)
    else:
        q = q.order_by(CourseProgress.updated_at.desc())
    row = (await db.execute(q)).scalar_one_or_none()
    if not row:
        row = CourseProgress(
            id=str(uuid.uuid4()),
            student_id=student_id,
            session_id=data.session_id,
            course=data.course,
        )
        db.add(row)
    row.course = data.course
    row.current_chapter = data.current_chapter
    row.current_topic = data.current_topic
    row.completed_chapters = data.completed_chapters
    row.quiz_scores = data.quiz_scores
    if data.mastery is not None:
        row.mastery = data.mastery
    if data.weak_points is not None:
        row.weak_points = data.weak_points
    await db.commit()
    return {"ok": True, "current_chapter": row.current_chapter, "current_topic": row.current_topic}


# 我的课程（挂在已稳定的 /api/course 下，避免新路由未加载）
from app.api.student_courses import (  # noqa: E402
    create_my_course,
    delete_my_course,
    list_my_courses,
)

router.add_api_route("/my-courses", list_my_courses, methods=["GET"], tags=["我的课程"])
router.add_api_route("/my-courses", create_my_course, methods=["POST"], tags=["我的课程"])
router.add_api_route("/my-courses/{course_name}", delete_my_course, methods=["DELETE"], tags=["我的课程"])
