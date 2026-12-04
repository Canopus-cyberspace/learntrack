from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass
class TextChunk:
    text: str
    source: str
    page: int = 0


def chunk_pages(
    pages: list, source: str, chunk_size: int = 600, overlap: int = 100
) -> list[TextChunk]:
    """将分页文本切块，保留原页码。"""
    chunks: list[TextChunk] = []
    for page in pages:
        page_num = getattr(page, "page_number", 1)
        text = getattr(page, "text", str(page))
        for c in chunk_text(text, source=source, chunk_size=chunk_size, overlap=overlap):
            c.page = page_num
            chunks.append(c)
    return chunks


def chunk_text(text: str, source: str, chunk_size: int = 500, overlap: int = 80) -> list[TextChunk]:
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    chunks: list[TextChunk] = []
    start = 0
    idx = 0
    while start < len(text):
        end = min(len(text), start + chunk_size)
        piece = text[start:end].strip()
        if piece:
            chunks.append(TextChunk(text=piece, source=source, page=idx + 1))
            idx += 1
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks
