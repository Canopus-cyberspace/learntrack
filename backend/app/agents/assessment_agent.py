"""Assessment Agent：综合多源学习数据生成评估"""

from __future__ import annotations

import json

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.profile_agent import PROFILE_KEYS
from app.core.llm import get_llm_client
from app.models.models import ChatMessage, LearningPath, Profile, Resource
from app.services.profile_helpers import get_quiz_stats


async def build_assessment_context(session_id: str, student_id: str, db: AsyncSession) -> dict:
    prof_row = (
        await db.execute(
            select(Profile).where(Profile.session_id == session_id, Profile.student_id == student_id)
        )
    ).scalar_one_or_none()
    profile = (
        {k: getattr(prof_row, k, "") or "" for k in PROFILE_KEYS}
        if prof_row
        else {k: "" for k in PROFILE_KEYS}
    )
    completeness = prof_row.completeness if prof_row else 0.0
    full_profile = prof_row.full_profile if prof_row and isinstance(prof_row.full_profile, dict) else {}
    mastery = full_profile.get("mastery", {}) if isinstance(full_profile, dict) else {}
    weak_points = full_profile.get("weak_points", []) if isinstance(full_profile, dict) else []

    chat_count = (
        await db.execute(
            select(func.count()).select_from(ChatMessage).where(
                ChatMessage.session_id == session_id,
                ChatMessage.student_id == student_id,
                ChatMessage.role == "user",
            )
        )
    ).scalar() or 0

    resource_count = (
        await db.execute(
            select(func.count()).select_from(Resource).where(
                Resource.session_id == session_id,
                Resource.student_id == student_id,
            )
        )
    ).scalar() or 0

    path_row = (
        await db.execute(
            select(LearningPath).where(
                LearningPath.session_id == session_id,
                LearningPath.student_id == student_id,
            )
        )
    ).scalar_one_or_none()
    path_progress = path_row.progress if path_row else 0
    path_total = len((path_row.path_data or {}).get("steps", [])) if path_row else 0

    quiz_stats = await get_quiz_stats(db, student_id, session_id=session_id)

    return {
        "profile": profile,
        "completeness": completeness,
        "chat_count": chat_count,
        "resource_count": resource_count,
        "path_progress": path_progress,
        "path_total": path_total,
        "quiz_total": quiz_stats["total"],
        "quiz_correct": quiz_stats["correct"],
        "quiz_accuracy": quiz_stats["accuracy"],
        "quiz_by_topic": quiz_stats["by_topic"],
        "mastery": mastery,
        "weak_points": weak_points,
    }


def score_dimensions(ctx: dict) -> dict[str, float]:
    c = ctx["completeness"]
    chat = min(ctx["chat_count"] / 10.0, 1.0)
    res = min(ctx["resource_count"] / 5.0, 1.0)
    path = ctx["path_progress"] / max(ctx["path_total"], 1)
    quiz_acc = float(ctx.get("quiz_accuracy") or 0.0)
    weak_penalty = min(len(ctx.get("weak_points") or []) / 5.0, 1.0)
    return {
        "知识掌握": round(min(1.0, c * 0.25 + res * 0.2 + path * 0.15 + quiz_acc * 0.4), 2),
        "学习投入": round(min(1.0, chat * 0.35 + path * 0.35 + res * 0.15 + quiz_acc * 0.15), 2),
        "薄弱环节": round(max(0.0, weak_penalty * 0.5 + (1.0 - quiz_acc) * 0.3 + (1.0 - c) * 0.2), 2),
    }


async def generate_report(ctx: dict) -> str:
    client = get_llm_client()
    dims = score_dimensions(ctx)
    prompt = (
        f"学习数据：{json.dumps({**ctx, 'dimensions': dims}, ensure_ascii=False)}\n"
        "请生成 200 字以内的学习效果评估报告，结合习题正确率与薄弱知识点，并给出 3 条可执行改进建议。"
    )
    return await client.chat(prompt, system="你是学习效果评估分析师，输出 Markdown")
