from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.database import get_db
from app.core.session_guard import require_session
from app.services.attachment_service import attachment_service, attachment_to_dict
from app.services.knowledge_service import knowledge_service

router = APIRouter()


@router.post("/upload")
async def upload_attachment(
    session_id: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    await require_session(db, session_id, student_id)
    if not file.filename:
        raise HTTPException(400, "缺少文件名")
    data = await file.read()
    if not data:
        raise HTTPException(400, "文件不能为空")
    try:
        row = await attachment_service.save_upload(
            db,
            session_id=session_id,
            student_id=student_id,
            filename=file.filename,
            data=data,
            content_type=file.content_type or "",
        )
        if row.kind == "document":
            try:
                result = knowledge_service.import_chat_attachment(
                    attachment_service.resolve_path(row),
                    attachment_id=row.id,
                    session_id=session_id,
                    student_id=student_id,
                )
                row.status = "indexed"
                row.metadata_json = {
                    **(row.metadata_json or {}),
                    "chunks_added": result.get("chunks_added", 0),
                    "text_preview": result.get("text_preview", ""),
                }
                await db.commit()
                await db.refresh(row)
            except Exception as exc:  # noqa: BLE001
                row.status = "error"
                row.metadata_json = {**(row.metadata_json or {}), "error": str(exc)}
                await db.commit()
                await db.refresh(row)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(500, f"附件上传失败：{exc}") from exc
    return {"attachment": attachment_to_dict(row)}
