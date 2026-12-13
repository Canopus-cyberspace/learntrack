"""Chroma 知识库：多课程、多格式导入、上传、检索"""

from __future__ import annotations

import re
import shutil
from pathlib import Path
from typing import Any

import chromadb
from chromadb.config import Settings as ChromaSettings

from app.core.config import settings
from app.services.course_classifier import (
    ClassificationResult,
    classify_course,
    classify_from_folder,
    list_course_catalog,
    list_course_ids,
)
from app.services.document_loader import SUPPORTED_EXTENSIONS, extract_text_sample, load_document_pages
from app.services.text_chunker import chunk_pages

COLLECTION = "LearnTrack_course"


def _safe_filename(name: str) -> str:
    name = Path(name).name
    return re.sub(r'[<>:"/\\|?*]', "_", name)


class KnowledgeService:
    def __init__(self) -> None:
        persist = Path(settings.CHROMA_PERSIST_DIR)
        persist.mkdir(parents=True, exist_ok=True)
        self._client = chromadb.PersistentClient(
            path=str(persist),
            settings=ChromaSettings(anonymized_telemetry=False),
        )
        self._ef = self._build_embedding_function()
        self._collection = self._client.get_or_create_collection(
            name=COLLECTION,
            metadata={"hnsw:space": "cosine"},
            embedding_function=self._ef,
        )

    def _build_embedding_function(self):
        if not settings.USE_LOCAL_EMBEDDING:
            return None
        from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

        return DefaultEmbeddingFunction()

    def _kb_root(self) -> Path:
        root = Path(settings.KNOWLEDGE_DIR)
        root.mkdir(parents=True, exist_ok=True)
        return root

    def _discover_files(self) -> list[Path]:
        kb = self._kb_root()
        files: list[Path] = []
        for ext in SUPPORTED_EXTENSIONS:
            files.extend(p for p in kb.rglob(f"*{ext}") if p.is_file())
        return sorted(set(files))

    def _rel(self, path: Path) -> str:
        return str(path.relative_to(self._kb_root())).replace("\\", "/")

    def _course_for_file(self, rel: str) -> str:
        folder_hit = classify_from_folder(rel)
        if folder_hit:
            return folder_hit.course
        return classify_course(Path(rel).name).course

    def _course_target_count(self, course_id: str) -> int:
        for item in list_course_catalog():
            if item.get("id") == course_id:
                return int(item.get("target_chapter_count") or 0)
        return 0

    def _featured_course(self) -> str:
        for item in list_course_catalog():
            if item.get("featured"):
                return item["id"]
        return settings.DEFAULT_COURSE

    def _course_chapter_files(self, course_id: str) -> list[str]:
        root = self._kb_root() / course_id
        if not root.exists():
            return []
        chapter_files: list[str] = []
        for path in sorted(root.iterdir()):
            if not path.is_file():
                continue
            if path.name in {"knowledge_dag.json", "课程索引.md"}:
                continue
            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue
            chapter_files.append(path.name)
        return chapter_files

    def list_courses(self) -> list[dict[str, Any]]:
        catalog = list_course_ids()
        kb = self._kb_root()
        counts: dict[str, int] = {c: 0 for c in catalog}
        files_by_course: dict[str, list[str]] = {c: [] for c in catalog}

        for path in self._discover_files():
            rel = self._rel(path)
            course = self._course_for_file(rel)
            if course not in counts:
                counts[course] = 0
                files_by_course[course] = []
            counts[course] += 1
            files_by_course[course].append(rel)

        result = []
        for cid in catalog:
            chapter_files = self._course_chapter_files(cid)
            target_chapters = self._course_target_count(cid)
            has_dag = (kb / cid / "knowledge_dag.json").exists()
            chapter_count = len(chapter_files)
            completeness_ratio = (
                round(min(1.0, chapter_count / target_chapters), 3)
                if target_chapters > 0
                else 0.0
            )
            result.append(
                {
                    "id": cid,
                    "file_count": counts.get(cid, 0),
                    "files": files_by_course.get(cid, [])[:50],
                    "chapter_count": chapter_count,
                    "chapter_files": chapter_files,
                    "target_chapter_count": target_chapters,
                    "has_dag": has_dag,
                    "completeness_ratio": completeness_ratio,
                    "is_complete": bool(target_chapters and chapter_count >= target_chapters and has_dag),
                    "is_featured": cid == self._featured_course(),
                }
            )
        extras = [k for k in counts if k not in catalog and counts[k] > 0]
        for cid in extras:
            chapter_files = self._course_chapter_files(cid)
            result.append(
                {
                    "id": cid,
                    "file_count": counts[cid],
                    "files": files_by_course.get(cid, [])[:50],
                    "chapter_count": len(chapter_files),
                    "chapter_files": chapter_files,
                    "target_chapter_count": 0,
                    "has_dag": (kb / cid / "knowledge_dag.json").exists(),
                    "completeness_ratio": 0.0,
                    "is_complete": False,
                    "is_featured": False,
                }
            )
        return result

    def status(self) -> dict[str, Any]:
        files = [self._rel(p) for p in self._discover_files()]
        courses = self.list_courses()
        emb = "bge-local" if self._ef else "chromadb-default"
        featured_course = next(
            (c for c in courses if c.get("is_featured")),
            next((c for c in courses if c["id"] == settings.DEFAULT_COURSE), None),
        )
        return {
            "course": settings.DEFAULT_COURSE,
            "courses": courses,
            "supported_formats": sorted(SUPPORTED_EXTENSIONS),
            "knowledge_dir": str(self._kb_root().resolve()),
            "file_count": len(files),
            "files": files[:50],
            "chunk_count": self._collection.count(),
            "chroma_ready": self._collection.count() > 0,
            "embedding": emb,
            "auto_classify": settings.ENABLE_COURSE_AUTO_CLASSIFY,
            "featured_course": featured_course,
            "featured_summary": (
                f"{featured_course['id']} 已覆盖 {featured_course['chapter_count']}/{featured_course['target_chapter_count']} 章节，"
                f"{'已具备完整答辩证据' if featured_course.get('is_complete') else '建议继续补充课程章节'}。"
                if featured_course and featured_course.get("target_chapter_count")
                else ""
            ),
        }

    async def save_upload(
        self, filename: str, data: bytes, manual_course: str | None = None
    ) -> dict[str, Any]:
        kb = self._kb_root()
        safe = _safe_filename(filename)
        ext = Path(safe).suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise ValueError(f"不支持 {ext}，请上传 {', '.join(sorted(SUPPORTED_EXTENSIONS))}")

        staging = kb / "_staging" / safe
        staging.parent.mkdir(parents=True, exist_ok=True)
        staging.write_bytes(data)

        sample = extract_text_sample(staging)
        from app.services.course_classifier import classify_course_with_llm

        clf: ClassificationResult = await classify_course_with_llm(safe, sample, manual_course)
        dest_dir = kb / clf.course
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / safe
        if dest.exists():
            stem, suffix = dest.stem, dest.suffix
            n = 1
            while dest.exists():
                dest = dest_dir / f"{stem}_{n}{suffix}"
                n += 1
        shutil.move(str(staging), str(dest))
        staging.parent.rmdir() if staging.parent.exists() and not any(staging.parent.iterdir()) else None

        return {
            "saved_as": self._rel(dest),
            "course": clf.course,
            "confidence": clf.confidence,
            "method": clf.method,
            "size_bytes": len(data),
        }

    def delete_file(self, relative_path: str) -> bool:
        kb = self._kb_root()
        target = (kb / relative_path).resolve()
        if not str(target).startswith(str(kb.resolve())):
            raise ValueError("非法路径")
        if not target.is_file():
            return False
        course = self._course_for_file(relative_path)
        rel = self._rel(target)
        target.unlink()
        # 删除该文件相关向量
        existing = self._collection.get(where={"source": rel})
        if existing and existing.get("ids"):
            self._collection.delete(ids=existing["ids"])
        return True

    def import_directory(self, course: str | None = None, force_rebuild: bool = False) -> dict[str, Any]:
        if force_rebuild:
            collection_names = {
                item.name if hasattr(item, "name") else str(item)
                for item in self._client.list_collections()
            }
            if COLLECTION in collection_names:
                self._client.delete_collection(COLLECTION)
            self._collection = self._client.get_or_create_collection(
                name=COLLECTION,
                metadata={"hnsw:space": "cosine"},
                embedding_function=self._ef,
            )

        imported = 0
        chunks_added = 0
        errors: list[str] = []

        for path in self._discover_files():
            rel = self._rel(path)
            file_course = course or self._course_for_file(rel)
            if course and file_course != course:
                # 指定课程时只索引该课程目录下的文件
                if not rel.startswith(f"{course}/"):
                    continue

            try:
                pages = load_document_pages(path)
                chunks = chunk_pages(pages, source=rel)
                if not chunks:
                    continue
                ids = [f"{file_course}:{rel}:{i}" for i in range(len(chunks))]
                docs = [c.text for c in chunks]
                metas = [
                    {
                        "course": file_course,
                        "source": rel,
                        "page": c.page,
                        "title": path.stem,
                        "format": path.suffix.lower(),
                    }
                    for c in chunks
                ]
                self._collection.upsert(ids=ids, documents=docs, metadatas=metas)
                imported += 1
                chunks_added += len(chunks)
            except Exception as e:
                errors.append(f"{rel}: {e}")

        return {
            "imported_files": imported,
            "chunks_added": chunks_added,
            "total_chunks": self._collection.count(),
            "errors": errors[:10],
        }

    def search(self, query: str, top_k: int = 3, course: str | None = None) -> list[dict[str, Any]]:
        total = self._collection.count()
        if total == 0:
            return []
        course_filter = course or None
        result = self._collection.query(
            query_texts=[query],
            n_results=min(top_k, total),
            where={"course": course_filter} if course_filter else None,
        )
        items: list[dict[str, Any]] = []
        docs = (result.get("documents") or [[]])[0]
        metas = (result.get("metadatas") or [[]])[0]
        dists = (result.get("distances") or [[]])[0]
        for doc, meta, dist in zip(docs, metas, dists):
            items.append(
                {
                    "text": doc,
                    "source": meta.get("source", ""),
                    "course": meta.get("course", ""),
                    "page": meta.get("page", 0),
                    "title": meta.get("title", ""),
                    "format": meta.get("format", ""),
                    "score": round(1 - float(dist), 4) if dist is not None else 0.0,
                }
            )
        return items

    def build_context(self, query: str, top_k: int = 3, course: str | None = None) -> str:
        return self.format_context(self.search(query, top_k=top_k, course=course))

    @staticmethod
    def format_context(hits: list[dict[str, Any]]) -> str:
        if not hits:
            return ""
        parts = []
        for i, h in enumerate(hits, 1):
            loc = h["source"]
            if h.get("page"):
                loc += f" p.{h['page']}"
            parts.append(f"[{i}] {loc} (相关度 {h['score']})\n{h['text']}")
        return "\n\n".join(parts)

    def import_chat_attachment(self, path: Path, *, attachment_id: str, session_id: str, student_id: str) -> dict[str, Any]:
        pages = load_document_pages(path)
        chunks = chunk_pages(pages, source=f"attachment:{attachment_id}:{path.name}")
        if not chunks:
            return {"chunks_added": 0, "text_preview": ""}
        course = f"session:{session_id}"
        ids = [f"{course}:{attachment_id}:{i}" for i in range(len(chunks))]
        docs = [c.text for c in chunks]
        metas = [
            {
                "course": course,
                "source": path.name,
                "page": c.page,
                "title": path.stem,
                "format": path.suffix.lower(),
                "attachment_id": attachment_id,
                "session_id": session_id,
                "student_id": student_id,
            }
            for c in chunks
        ]
        self._collection.upsert(ids=ids, documents=docs, metadatas=metas)
        return {
            "chunks_added": len(chunks),
            "text_preview": docs[0][:500] if docs else "",
        }

    def build_session_context(self, query: str, *, session_id: str, top_k: int = 4) -> tuple[str, list[dict[str, Any]]]:
        hits = self.search(query, top_k=top_k, course=f"session:{session_id}")
        if not hits:
            return "", []
        parts = []
        for i, h in enumerate(hits, 1):
            loc = h["source"]
            if h.get("page"):
                loc += f" p.{h['page']}"
            parts.append(f"[附件{i}] {loc} (相关度 {h['score']})\n{h['text']}")
        return "\n\n".join(parts), hits


knowledge_service = KnowledgeService()
