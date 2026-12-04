"""知识点讲解视频 — 云端 provider（MiniMax / Wan / Seedance）"""

from __future__ import annotations

import asyncio
import hashlib
import logging
from pathlib import Path
from typing import Any, AsyncIterator, Callable

import httpx

from app.core.config import settings
from app.core.llm import get_llm_client

logger = logging.getLogger(__name__)

SCRIPT_SYSTEM = """你是教学视频编剧。只输出 JSON，不要 Markdown。
格式：
{
  "title": "视频标题",
  "summary": "一句话摘要",
  "video_prompt": "用于 AI 文生视频的中文画面描述（教学场景、风格、多镜头叙事，80-200字）",
  "scenes": [
    {"title": "镜头标题", "narration": "旁白全文", "bullets": ["要点1", "要点2"]}
  ]
}
要求：3-4 个镜头，旁白口语化、适合大学生，总时长约 10 秒。"""

ProgressFn = Callable[[str, str, dict[str, Any] | None], None]

VIDEO_MARKER_START = "<!--lt-video-->"
VIDEO_MARKER_END = "<!--/lt-video-->"


def _video_dir() -> Path:
    root = Path(settings.VIDEO_OUTPUT_DIR)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _wan_headers() -> dict[str, str]:
    key = settings.QWEN_API_KEY.strip()
    if not key:
        raise ValueError("QWEN_API_KEY 未配置，无法调用通义万相")
    return {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable",
    }


def _minimax_headers() -> dict[str, str]:
    key = settings.MINIMAX_API_KEY.strip()
    if not key:
        raise ValueError("MINIMAX_API_KEY 未配置，无法调用 MiniMax 视频")
    return {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }


def _target_video_duration(provider: str) -> int:
    if provider == "minimax":
        resolution = settings.MINIMAX_VIDEO_RESOLUTION.strip().upper() or "768P"
        duration = int(settings.MINIMAX_VIDEO_DURATION or 6)
        if resolution == "1080P":
            return 6
        return 10 if duration >= 10 else 6
    return max(2, min(15, int(settings.WAN_VIDEO_DURATION)))


def _build_video_prompt(script: dict[str, Any], course: str, question: str, provider: str) -> str:
    custom = script.get("video_prompt") or script.get("seedance_prompt")
    scenes = script.get("scenes") or []
    if custom and not scenes:
        return str(custom)

    duration = _target_video_duration(provider)
    title = script.get("title") or question[:40]
    if not scenes:
        return (
            f"教学讲解视频《{title}》，{course}课程。"
            f"专业教育动画风格，干净课件与黑板元素，镜头平稳，中文字幕感，讲解：{question}。"
        )

    per = max(2, duration // len(scenes))
    parts: list[str] = [f"教学讲解视频《{title}》，{course}课程，专业教育动画风格，16:9 横屏。"]
    t = 0
    for idx, scene in enumerate(scenes):
        end = min(duration, t + per) if idx < len(scenes) - 1 else duration
        bullets = "，".join(scene.get("bullets") or [])
        narr = str(scene.get("narration") or scene.get("title") or "")
        parts.append(
            f"第{idx + 1}个镜头[{t}-{end}秒] {scene.get('title', '讲解')}：{bullets}。{narr}"
        )
        t = end
    if custom:
        parts.append(str(custom))
    return " ".join(parts)


def _minimax_video_options() -> tuple[str, int]:
    resolution = (settings.MINIMAX_VIDEO_RESOLUTION or "768P").strip().upper()
    duration = int(settings.MINIMAX_VIDEO_DURATION or 6)
    if resolution not in {"768P", "1080P"}:
        resolution = "768P"
    if resolution == "1080P":
        return resolution, 6
    return resolution, 10 if duration >= 10 else 6


async def _generate_script(question: str, course: str, context: str) -> dict[str, Any]:
    client = get_llm_client()
    prompt = f"课程：{course}\n知识点问题：{question}"
    if context:
        prompt = f"参考资料：\n{context}\n\n{prompt}"
    raw = await client.chat_json(prompt, system=SCRIPT_SYSTEM)
    scenes = raw.get("scenes")
    if not isinstance(scenes, list) or len(scenes) < 3:
        raise ValueError("视频编剧模型未返回至少 3 个真实分镜")
    for index, scene in enumerate(scenes, 1):
        if not isinstance(scene, dict) or not str(scene.get("narration", "")).strip():
            raise ValueError(f"视频分镜 {index} 缺少旁白")
    if not str(raw.get("video_prompt") or raw.get("seedance_prompt") or "").strip():
        raise ValueError("视频编剧模型未返回画面提示词")
    return raw


async def _wan_create_task(prompt: str) -> str:
    if not settings.wan_configured:
        raise ValueError("未配置 QWEN_API_KEY 或 WAN_VIDEO_MODEL")
    url = f"{settings.wan_api_base()}/services/aigc/video-generation/video-synthesis"
    body: dict[str, Any] = {
        "model": settings.WAN_VIDEO_MODEL.strip(),
        "input": {
            "prompt": prompt,
            "negative_prompt": "低质量，模糊，变形，水印，血腥，真人面部特写",
        },
        "parameters": {
            "size": settings.WAN_VIDEO_SIZE,
            "duration": int(settings.WAN_VIDEO_DURATION),
            "prompt_extend": True,
            "watermark": False,
        },
    }
    if settings.WAN_VIDEO_SHOT_TYPE.strip():
        body["parameters"]["shot_type"] = settings.WAN_VIDEO_SHOT_TYPE.strip()

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=body, headers=_wan_headers())
        if resp.status_code >= 400:
            raise RuntimeError(f"万相创建任务失败 HTTP {resp.status_code}: {resp.text[:300]}")
        data = resp.json()

    if data.get("code"):
        raise RuntimeError(data.get("message") or data.get("code") or "万相创建任务失败")

    output = data.get("output") or {}
    task_id = output.get("task_id")
    if not task_id:
        raise RuntimeError(f"万相未返回 task_id: {data}")
    return str(task_id)


async def _wan_poll_video_url(task_id: str, on_progress: ProgressFn | None = None) -> str:
    url = f"{settings.wan_api_base()}/tasks/{task_id}"
    headers = {"Authorization": f"Bearer {settings.QWEN_API_KEY.strip()}"}
    for i in range(90):
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        output = data.get("output") or {}
        status = (output.get("task_status") or "").upper()
        if on_progress:
            on_progress("wan_poll", f"万相生成中… ({status or 'PENDING'})", {"attempt": i + 1})
        if status == "SUCCEEDED":
            video_url = output.get("video_url")
            if video_url:
                return str(video_url)
            raise RuntimeError(f"万相任务成功但未返回 video_url: {data}")
        if status in ("FAILED", "CANCELED", "UNKNOWN"):
            raise RuntimeError(output.get("message") or output.get("code") or f"万相生成失败: {status}")
        await asyncio.sleep(8)
    raise TimeoutError("万相视频生成超时（约 12 分钟），请稍后重试")


async def _ark_create_task(prompt: str) -> str:
    if not settings.ark_configured or not settings.DOUBAO_VIDEO_MODEL.strip():
        raise ValueError("未配置 ARK_API_KEY 或 DOUBAO_VIDEO_MODEL")
    url = f"{settings.ARK_BASE_URL.rstrip('/')}/contents/generations/tasks"
    body = {
        "model": settings.DOUBAO_VIDEO_MODEL.strip(),
        "content": [{"type": "text", "text": f"{prompt} --duration 5 --ratio 16:9"}],
    }
    headers = {"Authorization": f"Bearer {settings.ARK_API_KEY.strip()}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=body, headers=headers)
        resp.raise_for_status()
        data = resp.json()
    task_id = data.get("id") or data.get("task_id")
    if not task_id:
        raise RuntimeError(f"Ark 未返回任务 ID: {data}")
    return str(task_id)


async def _ark_poll_video_url(task_id: str, on_progress: ProgressFn | None = None) -> str:
    url = f"{settings.ARK_BASE_URL.rstrip('/')}/contents/generations/tasks/{task_id}"
    headers = {"Authorization": f"Bearer {settings.ARK_API_KEY.strip()}"}
    for i in range(60):
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        status = (data.get("status") or "").lower()
        if on_progress:
            on_progress("ark_poll", f"Seedance 生成中… ({status or 'queued'})", {"attempt": i + 1})
        if status in ("succeeded", "success", "completed"):
            content = data.get("content") or {}
            if isinstance(content, list) and content:
                content = content[0]
            video_url = content.get("video_url") or content.get("url") or data.get("video_url")
            if video_url:
                return str(video_url)
            raise RuntimeError(f"任务成功但未找到 video_url: {data}")
        if status in ("failed", "error", "cancelled"):
            raise RuntimeError(data.get("error") or data.get("message") or "Seedance 生成失败")
        await asyncio.sleep(8)
    raise TimeoutError("Seedance 生成超时，请稍后重试")


async def _minimax_create_task(prompt: str) -> str:
    if not settings.minimax_configured:
        raise ValueError("未配置 MINIMAX_API_KEY 或 MINIMAX_VIDEO_MODEL")
    resolution, duration = _minimax_video_options()
    url = f"{settings.MINIMAX_BASE_URL.rstrip('/')}/v1/video_generation"
    body: dict[str, Any] = {
        "model": settings.MINIMAX_VIDEO_MODEL.strip(),
        "prompt": prompt,
        "duration": duration,
        "resolution": resolution,
        "prompt_optimizer": bool(settings.MINIMAX_VIDEO_PROMPT_OPTIMIZER),
    }
    if settings.MINIMAX_VIDEO_FAST_PRETREATMENT:
        body["fast_pretreatment"] = True

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=body, headers=_minimax_headers())
        if resp.status_code >= 400:
            raise RuntimeError(f"MiniMax 创建任务失败 HTTP {resp.status_code}: {resp.text[:300]}")
        data = resp.json()

    base_resp = data.get("base_resp") or {}
    if base_resp.get("status_code") not in (None, 0):
        raise RuntimeError(base_resp.get("status_msg") or f"MiniMax 创建任务失败: {data}")
    task_id = data.get("task_id")
    if not task_id:
        raise RuntimeError(f"MiniMax 未返回 task_id: {data}")
    return str(task_id)


async def _minimax_poll_video_url(task_id: str, on_progress: ProgressFn | None = None) -> str:
    base = settings.MINIMAX_BASE_URL.rstrip("/")
    query_url = f"{base}/v1/query/video_generation"
    retrieve_url = f"{base}/v1/files/retrieve"
    for i in range(90):
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(query_url, params={"task_id": task_id}, headers=_minimax_headers())
            resp.raise_for_status()
            data = resp.json()

        status = str(data.get("status") or "").lower()
        if on_progress:
            on_progress("minimax_poll", f"MiniMax 生成中… ({status or 'queueing'})", {"attempt": i + 1})
        if status == "success":
            file_id = data.get("file_id")
            if not file_id:
                raise RuntimeError(f"MiniMax 任务成功但未返回 file_id: {data}")
            async with httpx.AsyncClient(timeout=30.0) as client:
                file_resp = await client.get(
                    retrieve_url,
                    params={"file_id": file_id},
                    headers=_minimax_headers(),
                )
                file_resp.raise_for_status()
                file_data = file_resp.json()
            file_info = file_data.get("file") or {}
            download_url = file_info.get("download_url")
            if download_url:
                return str(download_url)
            raise RuntimeError(f"MiniMax 未返回 download_url: {file_data}")
        if status == "fail":
            base_resp = data.get("base_resp") or {}
            raise RuntimeError(base_resp.get("status_msg") or "MiniMax 生成失败")
        await asyncio.sleep(8)
    raise TimeoutError("MiniMax 视频生成超时（约 12 分钟），请稍后重试")


async def _download_to_local(video_url: str, dest: Path) -> Path:
    async with httpx.AsyncClient(timeout=180.0, follow_redirects=True) as client:
        resp = await client.get(video_url)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
    return dest


def public_video_url(filename: str) -> str:
    return f"/api/media/videos/{filename}"


def wrap_video_answer(title: str, payload: dict[str, Any]) -> str:
    import json

    body = json.dumps(payload, ensure_ascii=False)
    video_url = payload.get("video_url") or ""
    provider = payload.get("provider") or ""
    head = f"## 视频讲解 · {title}\n\n"
    if provider:
        head += f"生成引擎：{provider}\n\n"
    if video_url:
        head += f"[在线播放]({video_url})\n\n"
    return f"{head}{VIDEO_MARKER_START}\n{body}\n{VIDEO_MARKER_END}\n"


def _cache_key(question: str, course: str) -> str:
    raw = f"{course}|{question}".encode("utf-8", errors="ignore")
    return hashlib.sha1(raw).hexdigest()[:16]


def _cache_paths(key: str) -> tuple[Path, Path]:
    mp4 = _video_dir() / f"{key}.mp4"
    meta = _video_dir() / f"{key}.json"
    return mp4, meta


async def _generate_remote_video(
    prompt: str,
    final_path: Path,
    on_progress: ProgressFn | None,
) -> str:
    provider = settings.resolve_video_provider()
    if provider == "minimax":
        resolution, duration = _minimax_video_options()
        if on_progress:
            on_progress(
                "minimax_submit",
                "提交 MiniMax 海螺视频任务…",
                {
                    "model": settings.MINIMAX_VIDEO_MODEL,
                    "resolution": resolution,
                    "duration": duration,
                },
            )
        task_id = await _minimax_create_task(prompt)
        if on_progress:
            on_progress("minimax_task", f"任务已创建 {task_id[:8]}…", {"task_id": task_id})
        remote_url = await _minimax_poll_video_url(task_id, on_progress)
        if on_progress:
            on_progress("download", "下载视频到本地…", None)
        await _download_to_local(remote_url, final_path)
        return "minimax"

    if provider == "seedance":
        if on_progress:
            on_progress("ark_submit", "提交 Seedance 视频任务…", None)
        task_id = await _ark_create_task(prompt)
        if on_progress:
            on_progress("ark_task", f"任务已创建 {task_id[:8]}…", {"task_id": task_id})
        remote_url = await _ark_poll_video_url(task_id, on_progress)
        if on_progress:
            on_progress("download", "下载视频到本地…", None)
        await _download_to_local(remote_url, final_path)
        return "seedance"

    if provider == "wan":
        if on_progress:
            on_progress("wan_submit", "提交通义万相视频任务…", {"model": settings.WAN_VIDEO_MODEL})
        task_id = await _wan_create_task(prompt)
        if on_progress:
            on_progress("wan_task", f"任务已创建 {task_id[:8]}…", {"task_id": task_id})
        remote_url = await _wan_poll_video_url(task_id, on_progress)
        if on_progress:
            on_progress("download", "下载视频到本地…", None)
        await _download_to_local(remote_url, final_path)
        return "wan"

    raise RuntimeError(
        "未配置可用视频生成引擎：当前支持 MiniMax、Seedance 或 Wan。"
    )


async def generate_tutor_video(
    *,
    question: str,
    course: str,
    context: str = "",
    on_progress: ProgressFn | None = None,
) -> dict[str, Any]:
    """生成讲解视频，返回 {video_url, provider, title, script}."""
    key = _cache_key(question, course)
    cached_mp4, cached_meta = _cache_paths(key)
    if cached_mp4.exists() and cached_mp4.stat().st_size > 1024:
        payload: dict[str, Any] | None = None
        if cached_meta.exists():
            try:
                import json

                payload = json.loads(cached_meta.read_text(encoding="utf-8"))
            except Exception as exc:  # noqa: BLE001
                logger.warning("invalid video cache metadata %s: %s", cached_meta, exc)
        if payload and payload.get("provider") and payload.get("title") and payload.get("script"):
            if on_progress:
                on_progress("cache", "命中已验证的视频缓存", {"video_url": public_video_url(cached_mp4.name)})
            return {
                "video_url": public_video_url(cached_mp4.name),
                "provider": payload["provider"],
                "title": payload["title"],
                "summary": payload.get("summary") or "",
                "script": payload["script"],
            }
        logger.warning("video cache ignored because provenance metadata is missing: %s", cached_mp4)

    if on_progress:
        on_progress("script", "编写分镜与旁白…", None)
    script = await _generate_script(question, course, context)
    prompt = _build_video_prompt(script, course, question, settings.resolve_video_provider())

    final_name = f"{key}.mp4"
    final_path = _video_dir() / final_name

    provider = await _generate_remote_video(prompt, final_path, on_progress)

    if on_progress:
        on_progress("done", "视频已就绪", {"provider": provider})

    result = {
        "video_url": public_video_url(final_name),
        "provider": provider,
        "title": script.get("title") or question[:40],
        "summary": script.get("summary") or "",
        "script": script,
    }
    try:
        import json

        cached_meta.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    except Exception as exc:  # noqa: BLE001
        logger.warning("video metadata cache write failed: %s", exc)
    return result


async def generate_tutor_video_events(
    question: str,
    course: str,
    context: str = "",
) -> AsyncIterator[dict[str, Any]]:
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()

    def on_progress(step: str, message: str, extra: dict[str, Any] | None = None) -> None:
        payload = {"type": "progress", "step": step, "message": message}
        if extra:
            payload.update(extra)
        queue.put_nowait(payload)

    async def run() -> None:
        try:
            result = await generate_tutor_video(
                question=question,
                course=course,
                context=context,
                on_progress=on_progress,
            )
            await queue.put({"type": "done", **result})
        except Exception as exc:  # noqa: BLE001
            await queue.put({"type": "error", "message": str(exc)})

    task = asyncio.create_task(run())
    try:
        while True:
            ev = await queue.get()
            yield ev
            if ev.get("type") in ("done", "error"):
                break
    finally:
        await task
