"""习题：提交、记录、掌握度更新"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.core.session_guard import require_session
from app.models.models import QuizRecord
from app.services.profile_helpers import save_quiz_record
from app.services.review_service import update_review_schedule

router = APIRouter()


class QuizAnswerRequest(BaseModel):
    session_id: str | None = None
    topic: str = ""
    quiz_type: str = ""
    difficulty: str = ""
    question: str = ""
    student_answer: str = ""
    correct_answer: str = ""
    is_correct: bool | None = None


class QuizAnswerItem(BaseModel):
    topic: str = ""
    question: str = ""
    correct_answer: str = ""
    user_answer: str = ""
    quiz_type: str = ""
    difficulty: str = ""


class QuizSubmitRequest(BaseModel):
    session_id: str | None = None
    answers: list[QuizAnswerItem] = Field(min_length=1)


@router.post("/record")
async def record_quiz_answer(
    req: QuizAnswerRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    record = await save_quiz_record(
        db,
        student_id,
        session_id=req.session_id,
        topic=req.topic,
        quiz_type=req.quiz_type,
        difficulty=req.difficulty,
        question=req.question,
        student_answer=req.student_answer,
        correct_answer=req.correct_answer,
        is_correct=req.is_correct,
    )
    schedule = await update_review_schedule(
        db, student_id, req.session_id, req.topic, bool(record.is_correct)
    )
    await db.commit()
    return {
        "ok": True,
        "id": record.id,
        "is_correct": bool(record.is_correct),
        "next_review_at": schedule.next_review_at.isoformat() if schedule else None,
    }


@router.post("/submit")
async def submit_quiz_batch(
    req: QuizSubmitRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    results = []
    correct_count = 0
    for ans in req.answers:
        topic = ans.topic or "未分类"
        record = await save_quiz_record(
            db,
            student_id,
            session_id=req.session_id,
            topic=topic,
            quiz_type=ans.quiz_type,
            difficulty=ans.difficulty,
            question=ans.question,
            student_answer=ans.user_answer,
            correct_answer=ans.correct_answer,
        )
        ok = bool(record.is_correct)
        schedule = await update_review_schedule(db, student_id, req.session_id, topic, ok)
        if ok:
            correct_count += 1
        results.append(
            {
                "topic": topic,
                "correct": ok,
                "user_answer": ans.user_answer,
                "correct_answer": ans.correct_answer,
                "next_review_at": schedule.next_review_at.isoformat() if schedule else None,
            }
        )
    await db.commit()
    total = len(results)
    return {
        "total": total,
        "correct_count": correct_count,
        "accuracy": round(correct_count / total, 2) if total else 0.0,
        "results": results,
    }


@router.get("/reviews/due")
async def due_reviews(
    session_id: str | None = None,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    from app.core.datetime_util import utc_now_naive
    from app.models.models import ReviewSchedule

    query = select(ReviewSchedule).where(
        ReviewSchedule.student_id == student_id,
        ReviewSchedule.next_review_at <= utc_now_naive(),
    )
    if session_id:
        query = query.where(ReviewSchedule.session_id == session_id)
    query = query.order_by(ReviewSchedule.next_review_at.asc()).limit(min(limit, 100))
    rows = (await db.execute(query)).scalars().all()
    return {
        "reviews": [
            {
                "topic": row.topic,
                "interval_days": row.interval_days,
                "repetitions": row.repetitions,
                "ease_factor": row.ease_factor,
                "next_review_at": row.next_review_at.isoformat(),
            }
            for row in rows
        ]
    }


@router.get("/history")
async def quiz_history(
    session_id: str | None = None,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    q = select(QuizRecord).where(QuizRecord.student_id == student_id)
    if session_id:
        q = q.where(QuizRecord.session_id == session_id)
    q = q.order_by(QuizRecord.created_at.desc()).limit(min(limit, 200))
    rows = (await db.execute(q)).scalars().all()
    return {
        "records": [
            {
                "id": r.id,
                "topic": r.topic,
                "quiz_type": r.quiz_type,
                "difficulty": r.difficulty,
                "question": r.question,
                "student_answer": r.student_answer,
                "correct_answer": r.correct_answer,
                "is_correct": bool(r.is_correct),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("/generate")
async def generate_targeted_quiz(
    topic: str = "",
    session_id: str | None = None,
    count: int = 5,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    """基于薄弱点 + 知识库生成评估用习题 JSON"""
    from app.agents.workers import run_worker

    if not settings.ENABLE_RESOURCE_GENERATION:
        from fastapi import HTTPException

        raise HTTPException(503, "资源生成已关闭")
    course = settings.DEFAULT_COURSE
    if session_id:
        session = await require_session(db, session_id, student_id)
        course = session.course or course
    t = topic or course
    _, content = await run_worker("quiz", t, course=course)
    return {"topic": t, "content": content, "format": "json"}
