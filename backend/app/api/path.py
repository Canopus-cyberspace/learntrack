import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.path_planner import plan_path
from app.agents.profile_agent import PROFILE_KEYS
from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.core.datetime_util import utc_now_naive
from app.core.session_guard import require_session
from app.models.models import LearningPath, Profile, QuizRecord, ReviewSchedule

router = APIRouter()


class PathGenerateRequest(BaseModel):
    session_id: str
    goal: str = Field(default="系统学习课程内容", max_length=300)


@router.get("/{session_id}")
async def get_path(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(LearningPath).where(
            LearningPath.session_id == session_id,
            LearningPath.student_id == student_id,
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        return {"session_id": session_id, "path": [], "summary": "", "progress": 0, "total": 0}
    steps = (row.path_data or {}).get("steps", [])
    return {
        "session_id": session_id,
        "path_id": row.id,
        "path": steps,
        "summary": (row.path_data or {}).get("summary", ""),
        "goal": (row.path_data or {}).get("goal", ""),
        "progress": row.progress,
        "total": len(steps),
        "pushed_resources": sum(1 for s in steps if s.get("resource_id")),
    }


@router.post("/generate")
async def generate_path(
    req: PathGenerateRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    if not settings.ENABLE_PATH_PLANNING:
        raise HTTPException(503, "学习路径模块已关闭")

    session = await require_session(db, req.session_id, student_id)

    prof = await db.execute(
        select(Profile).where(Profile.session_id == req.session_id, Profile.student_id == student_id)
    )
    profile_row = prof.scalar_one_or_none()
    profile = (
        {k: getattr(profile_row, k, "") or "" for k in PROFILE_KEYS}
        if profile_row
        else {k: "" for k in PROFILE_KEYS}
    )

    steps, summary = await plan_path(
        req.goal, profile, req.session_id, student_id, db, course=session.course
    )

    result = await db.execute(
        select(LearningPath).where(
            LearningPath.session_id == req.session_id,
            LearningPath.student_id == student_id,
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        row = LearningPath(id=str(uuid.uuid4()), session_id=req.session_id, student_id=student_id)
        db.add(row)

    row.path_data = {"steps": steps, "summary": summary, "goal": req.goal}
    row.progress = 0
    await db.commit()

    return {
        "path_id": row.id,
        "path": steps,
        "summary": summary,
        "total": len(steps),
        "pushed_resources": sum(1 for s in steps if s.get("resource_id")),
    }


@router.get("/dag/{course}")
async def get_course_dag(course: str, _: str = Depends(require_auth)):
    from app.services.dag_service import load_dag, topo_order

    dag = load_dag(course)
    if not dag:
        raise HTTPException(404, f"课程 {course} 暂无知识 DAG")
    return {
        "course": course,
        "nodes": dag.get("nodes", []),
        "edges": dag.get("edges", []),
        "order": topo_order(dag),
    }


@router.get("/{session_id}/today")
async def get_today_plan(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    """返回卡片、提醒和首页共用的轻量今日学习摘要。"""
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(LearningPath).where(
            LearningPath.session_id == session_id,
            LearningPath.student_id == student_id,
        )
    )
    row = result.scalar_one_or_none()
    steps = (row.path_data or {}).get("steps", []) if row else []
    pending = [step for step in steps if not step.get("completed")]

    review_result = await db.execute(
        select(ReviewSchedule)
        .where(
            ReviewSchedule.student_id == student_id,
            ReviewSchedule.session_id == session_id,
            ReviewSchedule.next_review_at <= utc_now_naive(),
        )
        .order_by(ReviewSchedule.next_review_at.asc())
        .limit(20)
    )
    review_topics: list[str] = []
    for review in review_result.scalars().all():
        topic = (review.topic or "").strip()
        if topic and topic not in review_topics:
            review_topics.append(topic)
        if len(review_topics) == 3:
            break

    # 兼容升级前已有错题：尚未生成调度时仍能出现在今日摘要。
    if not review_topics:
        quiz_result = await db.execute(
            select(QuizRecord)
            .where(
                QuizRecord.student_id == student_id,
                QuizRecord.session_id == session_id,
                QuizRecord.is_correct == 0,
            )
            .order_by(QuizRecord.created_at.desc())
            .limit(20)
        )
        for quiz in quiz_result.scalars().all():
            topic = (quiz.topic or "").strip()
            if topic and topic not in review_topics:
                review_topics.append(topic)
            if len(review_topics) == 3:
                break

    tasks = [
        {
            "step": int(step.get("step", index + 1)),
            "title": str(step.get("topic") or step.get("title") or "继续学习"),
            "resource_type": str(step.get("resource_type") or "学习资料"),
        }
        for index, step in enumerate(pending[:3])
    ]
    if not tasks and review_topics:
        tasks = [
            {"step": 0, "title": f"复习：{topic}", "resource_type": "错题复习"}
            for topic in review_topics
        ]

    total = len(steps)
    completed = sum(1 for step in steps if step.get("completed"))
    return {
        "session_id": session_id,
        "card_title": "今日待学",
        "tasks": tasks,
        "review_topics": review_topics,
        "completed": completed,
        "total": total,
        "recommended_minutes": max(10, min(45, len(tasks) * 15)) if tasks else 0,
        "all_done": total > 0 and completed == total,
    }


@router.put("/{session_id}/step/{step_no}")
async def complete_step(
    session_id: str,
    step_no: int,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    result = await db.execute(
        select(LearningPath).where(
            LearningPath.session_id == session_id,
            LearningPath.student_id == student_id,
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "路径不存在")
    steps = (row.path_data or {}).get("steps", [])
    matched = False
    for step in steps:
        if int(step.get("step", 0)) == step_no:
            step["completed"] = True
            matched = True
    if not matched:
        raise HTTPException(404, "学习步骤不存在")
    row.path_data = {**(row.path_data or {}), "steps": steps}
    row.progress = sum(1 for s in steps if s.get("completed"))
    await db.commit()
    return {"ok": True, "progress": row.progress, "total": len(steps)}
