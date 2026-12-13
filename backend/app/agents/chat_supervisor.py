"""对话意图识别与多 Agent 调度（轻量 Supervisor）"""

from __future__ import annotations

import json
import logging
import re

from app.agents.workers import WORKER_LABELS, run_worker
from app.core.config import settings
from app.core.llm import get_llm_client

logger = logging.getLogger(__name__)

INTENT_KEYWORDS: dict[str, list[str]] = {
    "generate_quiz": ["出题", "习题", "quiz", "练习", "测试题", "考我"],
    "generate_doc": ["生成文档", "讲一讲", "笔记", "文档"],
    "generate_mindmap": ["思维导图", "脑图", "导图"],
    "generate_code": ["代码", "示例", "demo", "程序"],
    "generate_video": ["视频脚本", "分镜"],
    "plan_path": ["学习路径", "七天", "7天", "计划", "规划路径"],
    "tutor": ["为什么", "怎么", "是什么", "什么意思", "如何", "讲解", "讲讲", "解释"],
    "build_profile": ["我是", "大一", "大二", "目标", "薄弱", "基础"],
}


def detect_intent_keyword(message: str) -> str | None:
    msg = message.lower()
    for intent, keys in INTENT_KEYWORDS.items():
        for k in keys:
            if k.lower() in msg:
                return intent
    return None


async def route_intent(message: str, profile: dict | None = None) -> dict:
    """返回 {intent, params, reason}"""
    kw = detect_intent_keyword(message)
    if kw:
        return {"intent": kw, "params": {"topic": _extract_topic(message)}, "reason": "keyword"}

    client = get_llm_client()
    system = """你是学径对话调度器。根据用户消息判断意图，只返回 JSON：
{"intent":"chat|build_profile|generate_quiz|generate_doc|generate_mindmap|generate_code|tutor|plan_path","params":{"topic":"知识点"},"reason":"简短原因"}"""
    try:
        data = await client.chat_json(
            f"用户消息：{message}\n画像摘要：{json.dumps(profile or {}, ensure_ascii=False)[:300]}",
            system=system,
        )
        allowed = {"chat", "build_profile", "generate_quiz", "generate_doc", "generate_mindmap", "generate_code", "tutor", "plan_path"}
        if data.get("intent") in allowed:
            return data
        raise ValueError("意图模型返回未知 intent")
    except Exception as exc:  # noqa: BLE001
        logger.warning("intent classifier unavailable: %s", exc)
        return {"intent": "chat", "params": {"topic": _extract_topic(message)}, "reason": "no_explicit_intent"}


def _extract_topic(message: str) -> str:
    for sep in ["关于", "讲讲", "学习", "出", "生成"]:
        if sep in message:
            parts = message.split(sep, 1)
            if len(parts) > 1 and parts[1].strip():
                return parts[1].strip()[:80]
    return message.strip()[:80] or settings.DEFAULT_COURSE


WORKER_INTENT_MAP = {
    "generate_quiz": "quiz",
    "generate_doc": "doc",
    "generate_mindmap": "mindmap",
    "generate_code": "code",
}


async def handle_intent(
    intent: str,
    message: str,
    params: dict,
    profile: dict,
    rag_context: str,
    *,
    course: str,
) -> tuple[str, str]:
    """返回 (reply, agent_label)"""
    topic = params.get("topic") or _extract_topic(message)

    if intent == "generate_video":
        return (
            f"关于「{topic}」的 **MP4 讲解视频** 请在 **智能辅导** 页切换到 **视频讲解** 模式生成；"
            "资料生成流水线提供文档、导图、习题与代码四类内容。",
            "tutor_video_hint",
        )

    if intent in WORKER_INTENT_MAP:
        rtype = WORKER_INTENT_MAP[intent]
        label, content = await run_worker(rtype, topic, course=course, context=rag_context)
        prefix = f"**[{WORKER_LABELS.get(rtype, rtype)}]** 已根据你的请求生成（主题：{topic}）\n\n"
        return prefix + content, f"worker:{rtype}"

    if intent == "plan_path":
        return (
            f"已识别你想规划学习路径（目标：{topic}）。请到 **学习路径** 页填写目标并点击「生成 7 天路径」，系统会结合 DAG 与画像推送资料。",
            "path_planner",
        )

    if intent == "tutor":
        client = get_llm_client()
        system = "你是辅导教师，引导式答疑，结合教材回答。"
        if rag_context:
            system += f"\n\n参考资料：\n{rag_context}"
        reply = await client.chat(message, system=system)
        return reply, "tutor"

    if intent == "build_profile":
        client = get_llm_client()
        reply = await client.chat(
            message,
            system="你是学径助手，通过对话了解学生学习基础、目标与薄弱点，语气友好。",
        )
        return reply, "profile"

    # default chat
    client = get_llm_client()
    system = "你是学径助手，友好、专业，帮助学生个性化学习。"
    if rag_context:
        system += f"\n\n参考教材片段：\n{rag_context}"
    reply = await client.chat(message, system=system)
    return reply, "chat"
