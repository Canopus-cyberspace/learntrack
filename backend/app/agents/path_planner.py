"""PathPlanner Agent：个性化 7 天学习路径 + 资源推送"""

from __future__ import annotations

import json
import re

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.services.dag_service import dag_to_path_steps, load_dag
from app.core.llm import get_llm_client
from app.models.models import Resource

SYSTEM = """你是学习路径规划智能体。根据学生画像与目标，输出 7 天学习路径。
只输出 JSON 数组，不要 markdown。每个元素字段：
step(1-7), day, topic, resource_type(doc|mindmap|quiz|code), what_to_do, estimated_time
resource_type 从四种资料类型中选一种，与步骤内容匹配。需要视频讲解时请在任务说明中提示前往「智能辅导 → 视频讲解」。"""

def _parse_steps(raw: str) -> list[dict]:
    text = raw.strip()
    match = re.search(r"\[[\s\S]*\]", text)
    if not match:
        raise ValueError("路径模型未返回 JSON 数组")
    try:
        data = json.loads(match.group(0))
        if not isinstance(data, list) or len(data) < 7:
            raise ValueError("路径模型必须返回 7 个步骤")
        steps: list[dict] = []
        for i, item in enumerate(data[:7], start=1):
            if not isinstance(item, dict):
                raise ValueError(f"路径步骤 {i} 不是对象")
            topic = str(item.get("topic", "")).strip()
            action = str(item.get("what_to_do", "")).strip()
            resource_type = str(item.get("resource_type", "")).strip()
            if not topic or not action or resource_type not in {"doc", "mindmap", "quiz", "code"}:
                raise ValueError(f"路径步骤 {i} 字段不完整")
            steps.append({
                "step": i,
                "day": str(item.get("day") or f"第{i}天"),
                "topic": topic,
                "resource_type": resource_type,
                "what_to_do": action,
                "estimated_time": str(item.get("estimated_time") or "45min"),
            })
        return steps[:7]
    except json.JSONDecodeError as exc:
        raise ValueError("路径模型返回了无效 JSON") from exc


async def _attach_resources(
    steps: list[dict],
    session_id: str,
    student_id: str,
    db: AsyncSession,
) -> list[dict]:
    result = await db.execute(
        select(Resource)
        .where(Resource.session_id == session_id, Resource.student_id == student_id)
        .order_by(Resource.created_at.desc())
    )
    resources = list(result.scalars().all())

    def topic_match(step_topic: str, res_topic: str) -> bool:
        if not step_topic or not res_topic:
            return False
        st, rt = step_topic.strip(), res_topic.strip()
        if st in rt or rt in st:
            return True
        return any(len(w) >= 2 and w in rt for w in st.replace("，", " ").split())

    enriched: list[dict] = []
    for step in steps:
        row = dict(step)
        rtype = row.get("resource_type", "doc")
        if rtype == "video":
            rtype = "doc"
            row["resource_type"] = "doc"
        step_topic = str(row.get("topic", ""))
        matched = next(
            (r for r in resources if r.type == rtype and topic_match(step_topic, r.topic or "")),
            None,
        )
        if not matched:
            matched = next((r for r in resources if r.type == rtype), None)
        if matched:
            row["resource_id"] = matched.id
            row["resource_title"] = f"[{matched.type}] {matched.topic}"
            row["resource_preview"] = (matched.content or "")[:80]
        else:
            row["resource_id"] = None
            row["resource_title"] = None
            row["push_hint"] = f"建议在学习资源页生成「{rtype}」类型资源"
        enriched.append(row)
    return enriched


async def plan_path(
    goal: str,
    profile: dict[str, str],
    session_id: str,
    student_id: str,
    db: AsyncSession,
    course: str | None = None,
) -> tuple[list[dict], str]:
    client = get_llm_client()
    course = course or settings.DEFAULT_COURSE
    dag_steps = dag_to_path_steps(goal, profile, course)
    if dag_steps:
        steps = dag_steps
        steps = await _attach_resources(steps, session_id, student_id, db)
        summary = f"已依据《{course}》知识 DAG 的先修关系和学生画像，为「{goal}」生成 7 天路径。"
        return steps, summary

    dag_hint = ""
    if dag := load_dag(course):
        topics = [n.get("title") for n in dag.get("nodes", [])[:12]]
        dag_hint = f"\n课程知识 DAG 节点（供参考顺序）：{', '.join(topics)}"

    prompt = (
        f"课程：{course}\n学习目标：{goal}\n"
        f"学生画像：{json.dumps(profile, ensure_ascii=False)}{dag_hint}\n"
        "请按先修关系输出 7 步学习路径 JSON 数组。"
    )
    raw = await client.chat(prompt, system=SYSTEM)
    steps = _parse_steps(raw)
    steps = await _attach_resources(steps, session_id, student_id, db)
    summary = f"已通过 {client.name} 为《{course}》目标「{goal}」规划 7 天路径并匹配已有资源。"
    return steps, summary
