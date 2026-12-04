from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.core.auth import require_auth
from app.core.config import settings
from app.services.knowledge_service import knowledge_service

router = APIRouter()

MAX_UPLOAD_MB = 50


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    top_k: int = Field(default=3, ge=1, le=10)
    course: str | None = None


class TrainRequest(BaseModel):
    course: str | None = None
    force_rebuild: bool = False


@router.get("/status")
async def knowledge_status(_: str = Depends(require_auth)):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    data = knowledge_service.status()
    data["rag_enabled"] = True
    return data


@router.get("/courses")
async def knowledge_courses(_: str = Depends(require_auth)):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    return {"courses": knowledge_service.list_courses(), "catalog": settings.course_catalog_ids}


@router.post("/upload")
async def knowledge_upload(
    file: UploadFile = File(...),
    course: str | None = Form(default=None),
    _: str = Depends(require_auth),
):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    if not file.filename:
        raise HTTPException(400, "缺少文件名")
    data = await file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(400, f"文件不能超过 {MAX_UPLOAD_MB}MB")
    try:
        result = await knowledge_service.save_upload(file.filename, data, manual_course=course or None)
        return result
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    except Exception as e:
        raise HTTPException(500, f"上传失败：{e}") from e


@router.delete("/files")
async def knowledge_delete_file(path: str, _: str = Depends(require_auth)):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    try:
        ok = knowledge_service.delete_file(path)
        if not ok:
            raise HTTPException(404, "文件不存在")
        return {"ok": True, "deleted": path}
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/train")
async def knowledge_train(req: TrainRequest, _: str = Depends(require_auth)):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    result = knowledge_service.import_directory(course=req.course, force_rebuild=req.force_rebuild)
    return result


@router.post("/search")
async def knowledge_search(req: SearchRequest, _: str = Depends(require_auth)):
    if not settings.ENABLE_KNOWLEDGE_RAG:
        raise HTTPException(503, "知识库检索已关闭")
    results = knowledge_service.search(req.query, top_k=req.top_k, course=req.course)
    return {"query": req.query, "course": req.course, "results": results, "count": len(results)}
