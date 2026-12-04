"""从对话中抽取学习画像（6 维）"""

from __future__ import annotations

import json
import re

from app.core.llm import get_llm_client

PROFILE_KEYS = [
    "knowledge_base",
    "cognitive_style",
    "error_patterns",
    "learning_goal",
    "learning_progress",
    "interest_direction",
]

SYSTEM = """你是学习画像抽取智能体。根据学生与系统的对话，更新 6 个维度画像。
只输出 JSON 对象，不要 markdown，不要解释。字段：
knowledge_base, cognitive_style, error_patterns, learning_goal, learning_progress, interest_direction
每个字段仅用一句话概括（不超过 50 字），不要罗列多个话题，不要重复。未知则保留原值或写「待了解」。"""


async def extract_profile(
    user_message: str,
    current: dict[str, str],
    recent_messages: list[str] | None = None,
) -> dict[str, str]:
    client = get_llm_client()
    history = ""
    if recent_messages:
        history = "近期对话：\n" + "\n".join(f"- {m}" for m in recent_messages[-6:]) + "\n\n"
    prompt = (
        f"当前画像：{json.dumps(current, ensure_ascii=False)}\n"
        f"{history}"
        f"学生最新消息：{user_message}\n"
        "请输出更新后的完整 JSON。"
    )
    raw = await client.chat(prompt, system=SYSTEM)
    return _parse_profile_json(raw, current)


def _parse_profile_json(raw: str, fallback: dict[str, str]) -> dict[str, str]:
    text = raw.strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("画像模型未返回 JSON 对象")
    try:
        data = json.loads(match.group(0))
        out = dict(fallback)
        for k in PROFILE_KEYS:
            if k in data and str(data[k]).strip():
                out[k] = str(data[k]).strip()
        return out
    except json.JSONDecodeError as exc:
        raise ValueError("画像模型返回了无效 JSON") from exc


def completeness(profile: dict[str, str]) -> float:
    filled = sum(1 for k in PROFILE_KEYS if profile.get(k, "").strip() and profile.get(k) != "待了解")
    return round(filled / len(PROFILE_KEYS), 2)
