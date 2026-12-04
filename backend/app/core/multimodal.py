"""千问多模态 — 委托主 LLM 客户端（QwenLLMClient）"""

from __future__ import annotations

from collections.abc import AsyncIterator
from pathlib import Path

from app.core.config import settings
from app.core.llm import QwenLLMClient, get_llm_client


class QwenMultimodalClient:
    name = "qwen-vl"

    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        if settings.qwen_configured:
            probe = QwenLLMClient()
            return await probe.check_connection(timeout)
        return False, "千问未配置（填写 QWEN_API_KEY 并设置 LLM_PROVIDER=qwen）"

    async def chat_stream(
        self,
        *,
        message: str,
        system: str = "",
        image_paths: list[tuple[Path, str]] | None = None,
    ) -> AsyncIterator[str]:
        images = image_paths or []

        if settings.qwen_configured:
            qwen = QwenLLMClient()
            async for token in qwen.chat_stream_multimodal(
                message=message,
                system=system,
                image_paths=images,
            ):
                yield token
            return

        if images:
            raise RuntimeError("图片理解需要配置 QWEN_API_KEY 与视觉模型")
        client = get_llm_client()
        async for token in client.chat_stream(message, system=system):
            yield token


qwen_multimodal_client = QwenMultimodalClient()
