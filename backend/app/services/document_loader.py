"""多格式教材解析：PDF / Word / PPT / Markdown / 纯文本"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

SUPPORTED_EXTENSIONS = {".md", ".txt", ".pdf", ".docx", ".pptx", ".ppt"}


@dataclass
class PageText:
    page_number: int
    text: str


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _load_md_txt(path: Path) -> list[PageText]:
    raw = path.read_text(encoding="utf-8", errors="ignore")
    if not raw.strip():
        return []
    # 按标题或固定长度分页，便于引用
    sections = re.split(r"(?=\n#{1,3}\s)", raw)
    pages: list[PageText] = []
    for i, sec in enumerate(sections, 1):
        t = _normalize(sec)
        if t:
            pages.append(PageText(page_number=i, text=t))
    if not pages:
        pages.append(PageText(page_number=1, text=_normalize(raw)))
    return pages


def _load_pdf(path: Path) -> list[PageText]:
    try:
        from pypdf import PdfReader
    except ImportError as e:
        raise RuntimeError("请安装 pypdf：pip install pypdf") from e

    reader = PdfReader(str(path))
    pages: list[PageText] = []
    for i, page in enumerate(reader.pages, 1):
        text = _normalize(page.extract_text() or "")
        if text:
            pages.append(PageText(page_number=i, text=text))
    return pages


def _load_docx(path: Path) -> list[PageText]:
    try:
        from docx import Document
    except ImportError as e:
        raise RuntimeError("请安装 python-docx：pip install python-docx") from e

    doc = Document(str(path))
    parts: list[str] = []
    for para in doc.paragraphs:
        t = para.text.strip()
        if t:
            parts.append(t)
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    full = _normalize("\n".join(parts))
    return [PageText(page_number=1, text=full)] if full else []


def _load_pptx(path: Path) -> list[PageText]:
    try:
        from pptx import Presentation
    except ImportError as e:
        raise RuntimeError("请安装 python-pptx：pip install python-pptx") from e

    prs = Presentation(str(path))
    pages: list[PageText] = []
    for i, slide in enumerate(prs.slides, 1):
        lines: list[str] = []
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                lines.append(shape.text.strip())
        text = _normalize("\n".join(lines))
        if text:
            pages.append(PageText(page_number=i, text=text))
    return pages


def load_document_pages(path: Path) -> list[PageText]:
    """按扩展名解析文档，返回带页码的文本列表。"""
    ext = path.suffix.lower()
    if ext in {".md", ".txt"}:
        return _load_md_txt(path)
    if ext == ".pdf":
        return _load_pdf(path)
    if ext == ".docx":
        return _load_docx(path)
    if ext in {".ppt", ".pptx"}:
        return _load_pptx(path)
    raise ValueError(f"不支持的文件格式：{ext}，支持 {', '.join(sorted(SUPPORTED_EXTENSIONS))}")


def extract_text_sample(path: Path, max_chars: int = 2000) -> str:
    """提取前若干字符，供课程自动分类使用。"""
    pages = load_document_pages(path)
    combined = " ".join(p.text for p in pages)
    return combined[:max_chars]
