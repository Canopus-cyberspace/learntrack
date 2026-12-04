import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import ReviewSchedule
from app.core.datetime_util import utc_now_naive


def sm2_next(
    quality: int,
    repetitions: int,
    interval_days: int,
    ease_factor: float,
) -> tuple[int, int, float]:
    """计算下一次 SM-2 状态；quality 范围为 0..5。"""
    quality = max(0, min(5, quality))
    if quality >= 3:
        if repetitions == 0:
            interval_days = 1
        elif repetitions == 1:
            interval_days = 6
        else:
            interval_days = max(1, round(interval_days * ease_factor))
        repetitions += 1
    else:
        repetitions = 0
        interval_days = 1

    ease_factor += 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)
    return repetitions, interval_days, max(1.3, round(ease_factor, 2))


async def update_review_schedule(
    db: AsyncSession,
    student_id: str,
    session_id: str | None,
    topic: str,
    is_correct: bool,
) -> ReviewSchedule | None:
    topic = topic.strip()
    if not topic:
        return None
    query = select(ReviewSchedule).where(
        ReviewSchedule.student_id == student_id,
        ReviewSchedule.topic == topic,
    )
    if session_id:
        query = query.where(ReviewSchedule.session_id == session_id)
    else:
        query = query.where(ReviewSchedule.session_id.is_(None))
    row = (await db.execute(query)).scalar_one_or_none()
    if row is None:
        row = ReviewSchedule(
            id=str(uuid.uuid4()),
            student_id=student_id,
            session_id=session_id,
            topic=topic,
            next_review_at=utc_now_naive(),
        )
        db.add(row)

    quality = 4 if is_correct else 2
    repetitions, interval_days, ease_factor = sm2_next(
        quality,
        row.repetitions or 0,
        row.interval_days or 0,
        row.ease_factor or 2.5,
    )
    row.repetitions = repetitions
    row.interval_days = interval_days
    row.ease_factor = ease_factor
    row.last_quality = quality
    row.next_review_at = utc_now_naive() + timedelta(days=interval_days)
    return row
