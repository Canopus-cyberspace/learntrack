from __future__ import annotations

import mimetypes
import re
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.models import ChatAttachment
from app.services.document_loader import SUPPORTED_EXTENSIONS

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
DOCUMENT_EXTENSIONS = SUPPORTED_EXTENSIONS
ALLOWED_EXTENSIONS = IMAGE_EXTENSIONS | DOCUMENT_EXTENSIONS


def _safe_filename(name: str) -> str:
    name = Path(name).name.strip() or "attachment"
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name)


def classify_attachment(filename: str, mime_type: str = "") -> str:
    ext = Path(filename).suffix.lower()
    if ext in IMAGE_EXTENSIONS or mime_type.startswith("image/"):
        return "image"
    if ext in DOCUMENT_EXTENSIONS:
        return "document"
    return "other"


def attachment_to_dict(row: ChatAttachment) -> dict[str, Any]:
    return {
        "id": row.id,
        "session_id": row.session_id,
        "message_id": row.message_id,
        "file_name": row.file_name,
        "mime_type": row.mime_type,
        "file_size": row.file_size,
        "kind": row.kind,
        "status": row.status,
        "metadata": row.metadata_json or {},
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


class AttachmentService:
    def root(self) -> Path:
        root = Path(settings.ATTACHMENT_DIR)
        root.mkdir(parents=True, exist_ok=True)
        return root

    def resolve_path(self, row: ChatAttachment) -> Path:
        root = self.root().resolve()
        path = Path(row.storage_path).resolve()
        if not str(path).startswith(str(root)):
            raise ValueError("非法附件路径")
        return path

    async def save_upload(
        self,
        db: AsyncSession,
        *,
        session_id: str,
        student_id: str,
        filename: str,
        data: bytes,
        content_type: str = "",
    ) -> ChatAttachment:
        safe = _safe_filename(filename)
        ext = Path(safe).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"不支持 {ext or '无扩展名'} 文件")

        max_bytes = settings.MAX_CHAT_ATTACHMENT_MB * 1024 * 1024
        if len(data) > max_bytes:
            raise ValueError(f"文件不能超过 {settings.MAX_CHAT_ATTACHMENT_MB}MB")

        kind = classify_attachment(safe, content_type)
        attachment_id = str(uuid.uuid4())
        dest_dir = self.root() / student_id / session_id
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / f"{attachment_id}{ext}"
        dest.write_bytes(data)

        mime_type = content_type or mimetypes.guess_type(safe)[0] or "application/octet-stream"
        row = ChatAttachment(
            id=attachment_id,
            session_id=session_id,
            student_id=student_id,
            file_name=safe,
            mime_type=mime_type,
            file_size=len(data),
            kind=kind,
            storage_path=str(dest),
            status="uploaded",
            metadata_json={},
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return row

    async def list_by_ids(
        self,
        db: AsyncSession,
        *,
        attachment_ids: list[str],
        session_id: str,
        student_id: str,
    ) -> list[ChatAttachment]:
        if not attachment_ids:
            return []
        result = await db.execute(
            select(ChatAttachment).where(
                ChatAttachment.id.in_(attachment_ids),
                ChatAttachment.session_id == session_id,
                ChatAttachment.student_id == student_id,
            )
        )
        rows = list(result.scalars().all())
        order = {aid: i for i, aid in enumerate(attachment_ids)}
        return sorted(rows, key=lambda row: order.get(row.id, 9999))

    async def attach_to_message(
        self,
        db: AsyncSession,
        *,
        attachments: list[ChatAttachment],
        message_id: str,
    ) -> None:
        for row in attachments:
            row.message_id = message_id
        if attachments:
            await db.commit()

    async def list_for_messages(
        self,
        db: AsyncSession,
        *,
        message_ids: list[str],
        session_id: str,
        student_id: str,
    ) -> dict[str, list[dict[str, Any]]]:
        if not message_ids:
            return {}
        result = await db.execute(
            select(ChatAttachment).where(
                ChatAttachment.message_id.in_(message_ids),
                ChatAttachment.session_id == session_id,
                ChatAttachment.student_id == student_id,
            )
        )
        grouped: dict[str, list[dict[str, Any]]] = {}
        for row in result.scalars().all():
            grouped.setdefault(row.message_id or "", []).append(attachment_to_dict(row))
        return grouped


attachment_service = AttachmentService()
