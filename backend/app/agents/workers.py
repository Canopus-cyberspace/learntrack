"""资料生成 Worker Agent（文档 / 导图 / 习题 / 代码 / 视频）"""

from __future__ import annotations

import asyncio
import json

from app.core.config import settings
from app.core.llm import get_llm_client
from app.services.knowledge_service import knowledge_service

WORKER_LABELS = {
    "doc": "讲解文档",
    "mindmap": "思维导图",
    "quiz": "练习题",
    "code": "代码案例",
    "video": "视频讲解",
}

WORKER_SYSTEMS = {
    "doc": "你是讲解文档生成智能体。输出 Markdown：标题、概念、要点、例题、小结。",
    "mindmap": "你是思维导图生成智能体。输出 Markdown，用层级列表表示导图结构，可加 mermaid mindmap 代码块。",
    "quiz": (
        "你是习题生成智能体。只输出 JSON，不要 Markdown。"
        '格式：{"quizzes":[{"type":"选择|填空|简答|应用","difficulty":"简单|中等|困难",'
        '"question":"题干","options":["A...","B..."]可选,"answer":"答案","explanation":"解析"}]}'
        "生成 5 道题，至少 3 道选择题。"
    ),
    "code": "你是代码案例生成智能体。输出 Markdown：问题描述、思路、Python/C 代码、复杂度分析。",
    "video": "你是视频脚本生成智能体。输出 Markdown 分镜脚本：镜头、旁白、画面、时长。",
}


async def run_worker(
    rtype: str, topic: str, *, course: str | None = None, context: str | None = None
) -> tuple[str, str]:
    """返回 (agent_name, content)"""
    label = WORKER_LABELS.get(rtype, rtype)
    system = WORKER_SYSTEMS.get(rtype, f"你是{label}生成智能体，输出 Markdown")
    course = course or settings.DEFAULT_COURSE
    prompt = f"课程：{course}\n主题：{topic}\n请生成「{label}」。"
    if settings.ENABLE_KNOWLEDGE_RAG:
        # An empty snapshot is a valid miss. Only standalone calls need a lookup.
        if context is None:
            context = await asyncio.to_thread(
                knowledge_service.build_context, topic, top_k=2, course=course
            )
        if context:
            prompt += f"\n\n参考教材：\n{context}"
    client = get_llm_client()
    if rtype == "quiz":
        data = await client.chat_json(prompt, system=system)
        quizzes = data.get("quizzes")
        if not isinstance(quizzes, list) or not quizzes:
            raise ValueError("习题模型未返回有效 quizzes 数组")
        content = json.dumps(data, ensure_ascii=False, indent=2)
    else:
        content = await client.chat(prompt, system=system)
        if not content.strip():
            raise ValueError(f"{label}模型返回空内容")
    return label, content
