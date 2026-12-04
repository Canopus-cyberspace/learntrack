from fastapi import APIRouter

from app.core.config import settings
from app.core.llm import get_llm_client
from app.core.multimodal import qwen_multimodal_client

router = APIRouter()


@router.get("/health")
async def health():
    client = get_llm_client()
    llm_ok, llm_detail = await client.check_connection()
    mm_ok, mm_detail = await qwen_multimodal_client.check_connection()
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "llm": {
            "active": client.name,
            "connected": llm_ok,
            "detail": llm_detail,
        },
        "multimodal": {
            "active": qwen_multimodal_client.name,
            "connected": mm_ok,
            "detail": mm_detail,
        },
    }


@router.get("/config/status")
async def config_status():
    """统一配置状态 — 填 Key 前后都可调用，用于检查缺什么。"""
    report = settings.config_report()
    client = get_llm_client()
    ok, detail = await client.check_connection()
    mm_ok, mm_detail = await qwen_multimodal_client.check_connection()
    report["llm"]["connected"] = ok
    report["llm"]["connection_detail"] = detail
    if settings.qwen_configured:
        report["multimodal"]["connected"] = mm_ok
        report["multimodal"]["connection_detail"] = mm_detail
    else:
        report["multimodal"]["connected"] = ok if client.name == "qwen" else mm_ok
        report["multimodal"]["connection_detail"] = detail if client.name == "qwen" else mm_detail
    return report
