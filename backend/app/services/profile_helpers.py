"""画像掌握度与习题记录联动"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import CourseProgress, Profile, QuizRecord


def _check_answer(correct: str, student: str) -> bool:
    if not student or not correct:
        return False
    c, s = correct.strip(), student.strip()
    if s.lower() == c.lower():
        return True
    letter = s[:1].upper() if s else ""
    if letter in "ABCD":
        if c == letter or c.startswith(f"{letter}.") or c.startswith(f"{letter}、"):
            return True
        if (s.startswith(f"{letter}.") or s.startswith(f"{letter}、")) and (
            c == letter or c.startswith(f"{letter}.") or c.startswith(f"{letter}、")
        ):
            return True
    if len(c) <= 30 and c.lower() in s.lower():
        return True
    return False


async def _get_or_create_course_progress(
    db: AsyncSession,
    student_id: str,
    session_id: str | None,
) -> CourseProgress:
    q = select(CourseProgress).where(CourseProgress.student_id == student_id)
    if session_id:
        q = q.where(CourseProgress.session_id == session_id)
    else:
        q = q.order_by(CourseProgress.updated_at.desc())
    cp = (await db.execute(q)).scalar_one_or_none()
    if not cp:
        cp = CourseProgress(
            id=str(uuid.uuid4()),
            student_id=student_id,
            session_id=session_id,
            mastery={},
            weak_points=[],
            quiz_scores={},
            completed_chapters=[],
        )
        db.add(cp)
    return cp


async def save_quiz_record(
    db: AsyncSession,
    student_id: str,
    *,
    session_id: str | None = None,
    topic: str = "",
    quiz_type: str = "",
    difficulty: str = "",
    question: str = "",
    student_answer: str = "",
    correct_answer: str = "",
    is_correct: bool | None = None,
) -> QuizRecord:
    del is_correct
    is_correct = _check_answer(correct_answer, student_answer)

    record = QuizRecord(
        id=str(uuid.uuid4()),
        student_id=student_id,
        session_id=session_id,
        topic=topic or "未分类",
        quiz_type=quiz_type,
        difficulty=difficulty,
        question=question,
        student_answer=student_answer,
        correct_answer=correct_answer,
        is_correct=1 if is_correct else 0,
    )
    db.add(record)
    await db.flush()
    await update_mastery_from_quiz(db, student_id, session_id, topic or "未分类", bool(is_correct))
    return record


async def update_mastery_from_quiz(
    db: AsyncSession,
    student_id: str,
    session_id: str | None,
    topic: str,
    is_correct: bool,
) -> None:
    accuracy = 1.0 if is_correct else 0.0
    cp = await _get_or_create_course_progress(db, student_id, session_id)

    mastery = dict(cp.mastery or {})
    old = float(mastery.get(topic, 0.0))
    new_m = round(old * 0.6 + accuracy * 0.4, 2)
    mastery[topic] = new_m
    cp.mastery = mastery

    weak = list(cp.weak_points or [])
    if new_m >= 0.8 and topic in weak:
        weak.remove(topic)
    elif new_m < 0.6 and topic not in weak:
        weak.append(topic)
    cp.weak_points = weak

    scores = dict(cp.quiz_scores or {})
    hist = scores.get(topic, {"correct": 0, "total": 0})
    hist["total"] = hist.get("total", 0) + 1
    if is_correct:
        hist["correct"] = hist.get("correct", 0) + 1
    scores[topic] = hist
    cp.quiz_scores = scores

    if session_id:
        prof_q = await db.execute(
            select(Profile).where(Profile.session_id == session_id, Profile.student_id == student_id)
        )
        prof = prof_q.scalar_one_or_none()
        if prof:
            fp = dict(prof.full_profile or {})
            fp["mastery"] = mastery
            fp["weak_points"] = weak
            prof.full_profile = fp
            if weak:
                prof.error_patterns = "、".join(weak[:5])


async def get_quiz_stats(
    db: AsyncSession,
    student_id: str,
    session_id: str | None = None,
    limit: int = 100,
) -> dict:
    q = select(QuizRecord).where(QuizRecord.student_id == student_id)
    if session_id:
        q = q.where(QuizRecord.session_id == session_id)
    q = q.order_by(QuizRecord.created_at.desc()).limit(limit)
    rows = list((await db.execute(q)).scalars().all())
    total = len(rows)
    correct = sum(1 for r in rows if r.is_correct)
    by_topic: dict[str, dict] = {}
    for r in rows:
        t = r.topic or "未分类"
        by_topic.setdefault(t, {"correct": 0, "total": 0})
        by_topic[t]["total"] += 1
        if r.is_correct:
            by_topic[t]["correct"] += 1
    return {
        "total": total,
        "correct": correct,
        "accuracy": round(correct / total, 2) if total else 0.0,
        "by_topic": by_topic,
        "records": rows,
    }
