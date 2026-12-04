"""Reviewer Agent：知识库对照 + 重叠度检查"""

from __future__ import annotations

from app.core.config import settings
from app.safety.content_filter import kb_overlap_score
from app.services.knowledge_service import knowledge_service

CITATION_HEADER = "\n\n---\n**知识库引用**\n"
WARNING_HEADER = "\n\n> ⚠️ **审阅提示**："


async def review_content(topic: str, content: str) -> tuple[str, list[str], dict]:
    """返回 (reviewed_content, sources, review_meta)"""
    meta: dict = {"overlap": 0.0, "warning": "", "reviewed": False}
    if not settings.ENABLE_KNOWLEDGE_RAG:
        return content, [], meta

    hits = knowledge_service.search(topic, top_k=3)
    sources = [h.get("source", "") for h in hits if h.get("source")]
    if not hits:
        meta["warning"] = "未检索到知识库匹配段落"
        return content, [], meta

    context = "\n".join(h.get("text", "") for h in hits)
    overlap = kb_overlap_score(content, context)
    meta["overlap"] = round(overlap, 3)
    meta["reviewed"] = True

    if overlap < 0.12:
        meta["warning"] = "生成内容与知识库重叠度较低，建议结合引用核对"

    if CITATION_HEADER.strip() in content or "知识库引用" in content:
        return content, sources, meta

    cites = []
    for h in hits[:2]:
        src = h.get("source", "")
        page = h.get("page", "")
        loc = f"{src} p.{page}" if page else src
        snippet = (h.get("text", "") or "")[:120].replace("\n", " ")
        cites.append(f"- {loc}：{snippet}…")

    reviewed = content + CITATION_HEADER + "\n".join(cites)
    if meta["warning"]:
        reviewed += WARNING_HEADER + meta["warning"]
    return reviewed, sources, meta
