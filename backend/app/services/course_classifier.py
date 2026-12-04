"""课程自动识别：文件名 + 正文关键词 +（可选）大模型"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from app.core.config import settings

_CATALOG_PATH = Path(__file__).resolve().parents[2] / "config" / "courses.json"


@dataclass
class ClassificationResult:
    course: str
    confidence: float
    method: str  # folder | keyword | llm | manual | default


def _load_catalog() -> list[dict]:
    if _CATALOG_PATH.exists():
        data = json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
        return data.get("courses", [])
    return [{"id": settings.DEFAULT_COURSE, "aliases": [settings.DEFAULT_COURSE]}]


def list_course_ids() -> list[str]:
    return [c["id"] for c in _load_catalog()]


def list_course_catalog() -> list[dict]:
    return _load_catalog()


def _score_text(text: str, catalog: list[dict]) -> tuple[str, float]:
    text_l = text.lower()
    best_id = settings.DEFAULT_COURSE
    best_score = 0.0
    for item in catalog:
        score = 0.0
        aliases = list(item.get("aliases", [])) + [item["id"]]
        for alias in aliases:
            alias_l = alias.lower()
            if alias_l in text_l:
                score += len(alias_l) * (3 if len(alias_l) > 4 else 1)
            if alias_l in text_l[:300]:
                score += 5
        if score > best_score:
            best_score = score
            best_id = item["id"]
    confidence = min(0.95, 0.35 + best_score * 0.05) if best_score > 0 else 0.0
    return best_id, confidence


def classify_from_folder(relative_path: str) -> ClassificationResult | None:
    parts = Path(relative_path.replace("\\", "/")).parts
    if len(parts) < 2:
        return None
    course_dir = parts[0]
    if course_dir in list_course_ids():
        return ClassificationResult(course=course_dir, confidence=1.0, method="folder")
    return None


def classify_course(filename: str, text_sample: str = "", manual_course: str | None = None) -> ClassificationResult:
    if manual_course and manual_course.strip():
        return ClassificationResult(course=manual_course.strip(), confidence=1.0, method="manual")

    catalog = _load_catalog()
    combined = f"{filename}\n{text_sample}"
    course, conf = _score_text(combined, catalog)

    if conf >= 0.45:
        return ClassificationResult(course=course, confidence=conf, method="keyword")

    if conf > 0:
        return ClassificationResult(course=course, confidence=conf, method="keyword")

    return ClassificationResult(course=settings.DEFAULT_COURSE, confidence=0.3, method="default")


async def classify_course_with_llm(
    filename: str, text_sample: str, manual_course: str | None = None
) -> ClassificationResult:
    """关键词优先；低置信度且已配置 LLM 时再调用模型。"""
    base = classify_course(filename, text_sample, manual_course)
    if base.method == "manual" or base.confidence >= 0.6:
        return base
    if not settings.configured_llm_providers() or not text_sample.strip():
        return base

    try:
        from app.core.llm import get_llm_client

        catalog = _load_catalog()
        ids = ", ".join(c["id"] for c in catalog)
        client = get_llm_client()
        prompt = (
            f"从以下课程中选择一个最匹配的，只返回课程名：{ids}\n"
            f"文件名：{filename}\n内容摘要：{text_sample[:800]}"
        )
        reply = (await client.chat(prompt)).strip().split("\n")[0].strip()
        for c in catalog:
            if c["id"] in reply or reply in c["id"]:
                return ClassificationResult(course=c["id"], confidence=0.78, method="llm")
    except Exception as exc:  # noqa: BLE001
        base.method = f"{base.method}:llm_error:{type(exc).__name__}"
    return base
