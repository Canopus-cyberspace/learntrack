"""统一大模型调用入口 — 后续 Agent 均通过此模块调 LLM。"""

from __future__ import annotations

import base64
import json
import logging
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from pathlib import Path

import httpx

from app.core.config import LLMProvider, settings

logger = logging.getLogger(__name__)


class BaseLLMClient(ABC):
    name: str = "base"

    @abstractmethod
    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        ...

    @abstractmethod
    async def chat(self, message: str, system: str = "") -> str:
        ...

    async def chat_stream(self, message: str, system: str = "") -> AsyncIterator[str]:
        """默认：先完整生成再分块输出；子类可覆盖为真流式。"""
        text = await self.chat(message, system=system)
        for i in range(0, len(text), 6):
            yield text[i : i + 6]

    async def chat_json(self, message: str, system: str = "", temperature: float = 0.5) -> dict:
        """请求 LLM 输出 JSON 并解析（容忍 markdown 代码块包裹）。"""
        import re

        text = await self.chat(message, system=system)
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
        if fence:
            text = fence.group(1)
        match = re.search(r"\{[\s\S]*\}", text)
        if not match:
            return {}
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            return {}


class SparkLLMClient(BaseLLMClient):
    name = "spark"

    def _auth_header(self) -> dict[str, str]:
        key = settings.SPARK_API_KEY.strip()
        if not key:
            raise ValueError("SPARK_API_KEY 未配置")
        if not key.startswith("Bearer"):
            key = f"Bearer {key}"
        return {"Authorization": key}

    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        if not settings.spark_configured:
            return False, "讯飞星火未配置（填写 IFLYTEK_* 或 SPARK_API_KEY）"
        try:
            async with httpx.AsyncClient(timeout=timeout, trust_env=settings.SPARK_TRUST_ENV_PROXY) as client:
                resp = await client.post(
                    settings.SPARK_BASE_URL,
                    headers={**self._auth_header(), "Content-Type": "application/json"},
                    json={
                        "model": settings.SPARK_MODEL,
                        "user": settings.SPARK_USER_ID,
                        "messages": [{"role": "user", "content": "ping"}],
                        "max_tokens": 8,
                        "stream": False,
                    },
                )
                if resp.status_code == 200:
                    return True, "讯飞星火连接成功"
                return False, f"星火 HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as exc:  # noqa: BLE001
            return False, f"星火连接失败: {exc}"

    async def chat(self, message: str, system: str = "") -> str:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=60.0, trust_env=settings.SPARK_TRUST_ENV_PROXY) as client:
            resp = await client.post(
                settings.SPARK_BASE_URL,
                headers={**self._auth_header(), "Content-Type": "application/json"},
                json={
                    "model": settings.SPARK_MODEL,
                    "user": settings.SPARK_USER_ID,
                    "messages": messages,
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                    "stream": False,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]

    async def chat_stream(self, message: str, system: str = "") -> AsyncIterator[str]:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=120.0, trust_env=settings.SPARK_TRUST_ENV_PROXY) as client:
            async with client.stream(
                "POST",
                settings.SPARK_BASE_URL,
                headers={**self._auth_header(), "Content-Type": "application/json"},
                json={
                    "model": settings.SPARK_MODEL,
                    "user": settings.SPARK_USER_ID,
                    "messages": messages,
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                    "stream": True,
                },
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        data = json.loads(payload)
                        content = data["choices"][0].get("delta", {}).get("content")
                        if content:
                            yield content
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue


class DeepSeekLLMClient(BaseLLMClient):
    name = "deepseek"

    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        if not settings.deepseek_configured:
            return False, "DeepSeek 未配置（DEEPSEEK_API_KEY）"
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.post(
                    f"{settings.DEEPSEEK_BASE_URL.rstrip('/')}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.DEEPSEEK_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": settings.DEEPSEEK_MODEL,
                        "messages": [{"role": "user", "content": "ping"}],
                        "max_tokens": 8,
                    },
                )
                if resp.status_code == 200:
                    return True, "DeepSeek 连接成功"
                return False, f"DeepSeek HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as exc:  # noqa: BLE001
            return False, f"DeepSeek 连接失败: {exc}"

    async def chat(self, message: str, system: str = "") -> str:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{settings.DEEPSEEK_BASE_URL.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.DEEPSEEK_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.DEEPSEEK_MODEL,
                    "messages": messages,
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]

    async def chat_stream(self, message: str, system: str = "") -> AsyncIterator[str]:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream(
                "POST",
                f"{settings.DEEPSEEK_BASE_URL.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.DEEPSEEK_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.DEEPSEEK_MODEL,
                    "messages": messages,
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                    "stream": True,
                },
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        data = json.loads(payload)
                        content = data["choices"][0].get("delta", {}).get("content")
                        if content:
                            yield content
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue


class QwenLLMClient(BaseLLMClient):
    """阿里千问 — OpenAI 兼容接口，支持文本与视觉多模态。"""

    name = "qwen"

    def _headers(self) -> dict[str, str]:
        key = settings.QWEN_API_KEY.strip()
        if not key:
            raise ValueError("QWEN_API_KEY 未配置")
        return {
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }

    def _completions_url(self) -> str:
        return f"{settings.QWEN_BASE_URL.rstrip('/')}/chat/completions"

    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        if not settings.qwen_configured:
            return False, "千问未配置（填写 QWEN_API_KEY）"
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.post(
                    self._completions_url(),
                    headers=self._headers(),
                    json={
                        "model": settings.QWEN_TEXT_MODEL,
                        "messages": [{"role": "user", "content": "ping"}],
                        "max_tokens": 8,
                    },
                )
                if resp.status_code == 200:
                    return True, f"千问连接成功（{settings.QWEN_TEXT_MODEL}）"
                return False, f"千问 HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as exc:  # noqa: BLE001
            return False, f"千问连接失败: {exc}"

    def _build_messages(self, message: str, system: str = "") -> list[dict]:
        messages: list[dict] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": message})
        return messages

    async def chat(self, message: str, system: str = "") -> str:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(
                self._completions_url(),
                headers=self._headers(),
                json={
                    "model": settings.QWEN_TEXT_MODEL,
                    "messages": self._build_messages(message, system),
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"]

    async def chat_stream(self, message: str, system: str = "") -> AsyncIterator[str]:
        async for token in self._stream_completions(
            self._build_messages(message, system),
            settings.QWEN_TEXT_MODEL,
        ):
            yield token

    async def chat_stream_multimodal(
        self,
        *,
        message: str,
        system: str = "",
        image_paths: list[tuple[Path, str]] | None = None,
    ) -> AsyncIterator[str]:
        images = image_paths or []
        content: list[dict] = [{"type": "text", "text": message}]
        for path, mime_type in images:
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            url = f"data:{mime_type or 'image/png'};base64,{encoded}"
            content.append({"type": "image_url", "image_url": {"url": url}})

        messages: list[dict] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": content})
        model = settings.QWEN_VL_MODEL if images else settings.QWEN_TEXT_MODEL
        async for token in self._stream_completions(messages, model):
            yield token

    async def _stream_completions(self, messages: list[dict], model: str) -> AsyncIterator[str]:
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream(
                "POST",
                self._completions_url(),
                headers=self._headers(),
                json={
                    "model": model,
                    "messages": messages,
                    "max_tokens": settings.SPARK_MAX_TOKENS,
                    "temperature": settings.SPARK_TEMPERATURE,
                    "stream": True,
                },
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        data = json.loads(payload)
                        content = data["choices"][0].get("delta", {}).get("content")
                        if content:
                            yield content
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue


_CLIENTS: dict[LLMProvider, BaseLLMClient] = {
    LLMProvider.QWEN: QwenLLMClient(),
    LLMProvider.SPARK: SparkLLMClient(),
    LLMProvider.DEEPSEEK: DeepSeekLLMClient(),
}


class FailoverLLMClient(BaseLLMClient):
    """只在已配置的真实模型之间故障切换，不制造模板结果。"""

    def __init__(self, clients: list[BaseLLMClient]):
        self.clients = clients
        self.name = "→".join(client.name for client in clients) or "unavailable"

    def _require_clients(self) -> None:
        if not self.clients:
            raise RuntimeError("未配置可用大模型，请至少配置 QWEN、DEEPSEEK 或 SPARK API Key")

    async def check_connection(self, timeout: float = 15.0) -> tuple[bool, str]:
        if not self.clients:
            return False, "未配置可用大模型"
        details: list[str] = []
        for client in self.clients:
            ok, detail = await client.check_connection(timeout)
            details.append(f"{client.name}: {detail}")
            if ok:
                return True, "; ".join(details)
        return False, "; ".join(details)

    async def chat(self, message: str, system: str = "") -> str:
        self._require_clients()
        errors: list[str] = []
        for client in self.clients:
            try:
                result = await client.chat(message, system=system)
                if result.strip():
                    return result
                raise RuntimeError("模型返回空内容")
            except Exception as exc:  # noqa: BLE001
                logger.warning("LLM provider %s failed: %s", client.name, exc)
                errors.append(f"{client.name}: {exc}")
        raise RuntimeError("所有已配置模型调用失败；" + "；".join(errors))

    async def chat_stream(self, message: str, system: str = "") -> AsyncIterator[str]:
        self._require_clients()
        errors: list[str] = []
        for client in self.clients:
            emitted = False
            try:
                async for token in client.chat_stream(message, system=system):
                    emitted = True
                    yield token
                if emitted:
                    return
                raise RuntimeError("模型流未返回内容")
            except Exception as exc:  # noqa: BLE001
                if emitted:
                    raise RuntimeError(f"{client.name} 流式响应中断：{exc}") from exc
                logger.warning("LLM stream provider %s failed: %s", client.name, exc)
                errors.append(f"{client.name}: {exc}")
        raise RuntimeError("所有已配置模型调用失败；" + "；".join(errors))


def get_llm_client() -> BaseLLMClient:
    clients = [_CLIENTS[provider] for provider in settings.configured_llm_providers()]
    return FailoverLLMClient(clients)


llm = get_llm_client()
