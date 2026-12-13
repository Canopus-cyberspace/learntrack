"""Exercise real scheduling with explicit gates instead of timing assumptions."""

import asyncio
import threading
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.agents import orchestrator as pipeline
from app.api import generate
from app.core.config import settings


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_RESOURCE_GENERATION", True)
    monkeypatch.setattr(settings, "ENABLE_KNOWLEDGE_RAG", False)


ARGS = (["doc", "code"], "COW", "session", "student", "OS")


def item(kind):
    return {"id": kind + "-id", "type": kind, "content": kind}


async def test_results_stream_by_completion_without_blocking_on_first(monkeypatch):
    release = asyncio.Event()

    async def worker(kind, *args):
        if kind == "doc":
            await asyncio.wait_for(release.wait(), timeout=3)
        return item(kind)

    monkeypatch.setattr(pipeline, "_generate_and_save", worker)
    stream = pipeline.stream_generate_events(*ARGS)
    async for event in stream:
        if event["type"] == "resource_done":
            assert event["resource_type"] == "code"
            assert event["resource_id"] == "code-id"
            release.set()
            break
    rest = [event async for event in stream]
    assert rest[0]["resource_type"] == "doc"
    assert rest[1:] == [{"type": "done"}]


@pytest.mark.parametrize("parallel", [True, False])
@pytest.mark.parametrize("empty", [True, False])
async def test_single_course_lookup_for_generation_and_review(monkeypatch, parallel, empty):
    monkeypatch.setattr(settings, "ENABLE_KNOWLEDGE_RAG", True)
    calls = []
    prompts = []
    main_thread = threading.get_ident()

    def search(topic, *, course, top_k):
        assert threading.get_ident() != main_thread
        calls.append((topic, course, top_k))
        return [] if empty else [
            {"text": "COW", "score": 1, "source": "book", "page": n} for n in (1, 2, 3)
        ]

    async def chat(prompt, **kwargs):
        prompts.append(prompt)
        return "COW"

    class DB:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        def add(self, row):
            assert row.student_id == "student"

        async def commit(self):
            pass

    client = SimpleNamespace(chat=chat, name="offline")
    monkeypatch.setattr(pipeline, "get_llm_client", lambda: client)
    monkeypatch.setattr("app.agents.workers.get_llm_client", lambda: client)
    monkeypatch.setattr(pipeline, "async_session", DB)
    monkeypatch.setattr(pipeline.knowledge_service, "search", search)
    results = await pipeline.generate_resources(*ARGS, parallel=parallel)
    assert calls == [("COW", "OS", 3)]
    assert [r["type"] for r in results] == ["doc", "code"]
    assert all(r["sources"] == ([] if empty else ["book"] * 3) for r in results)
    assert len(prompts) == 2
    for prompt in prompts:
        assert "课程：OS" in prompt
        assert ("book p.2" in prompt) == (not empty)
        assert "book p.3" not in prompt


@pytest.mark.parametrize("streaming", [True, False])
async def test_failure_cancels_and_joins_siblings(monkeypatch, streaming):
    started = asyncio.Event()
    stopped = asyncio.Event()

    async def worker(kind, *args):
        if kind == "code":
            await started.wait()
            raise ValueError("model failed")
        try:
            started.set()
            await asyncio.Event().wait()
        finally:
            await asyncio.sleep(0)
            stopped.set()

    monkeypatch.setattr(pipeline, "_generate_and_save", worker)
    with pytest.raises(ValueError, match="model failed"):
        if streaming:
            async for event in pipeline.stream_generate_events(*ARGS):
                assert event["type"] != "done"
        else:
            await pipeline.generate_resources(*ARGS)
    assert stopped.is_set()


async def test_disconnect_during_asgi_send_closes_suspended_generator(monkeypatch):
    started = asyncio.Event()
    sending = asyncio.Event()
    stopped = asyncio.Event()

    async def worker(kind, *args):
        if kind == "code":
            await started.wait()
            return item(kind)
        try:
            started.set()
            await asyncio.Event().wait()
        finally:
            stopped.set()

    async def send(message):
        if b"resource_done" in message.get("body", b""):
            sending.set()
            await asyncio.Event().wait()

    async def receive():
        await sending.wait()
        return {"type": "http.disconnect"}

    monkeypatch.setattr(pipeline, "_generate_and_save", worker)
    guard = AsyncMock(return_value=SimpleNamespace(course="OS"))
    monkeypatch.setattr(generate, "require_session", guard)
    req = generate.GenerateRequest(types=ARGS[0], topic="COW", session_id="session")
    response = await generate.generate_stream(req, db=None, student_id="student")
    await asyncio.wait_for(response({}, receive, send), timeout=3)
    guard.assert_awaited_once_with(None, "session", "student")
    assert stopped.is_set()


@pytest.mark.parametrize("route", [generate.generate_send, generate.generate_stream])
async def test_invalid_batches_fail_before_scheduling(monkeypatch, route):
    guard = AsyncMock(side_effect=HTTPException(404))
    monkeypatch.setattr(generate, "require_session", guard)
    req = generate.GenerateRequest(types=["doc", "doc"], topic="COW", session_id="other")
    with pytest.raises(HTTPException) as error:
        await route(req, db=None, student_id="student")
    assert error.value.status_code == 400
    guard.assert_not_awaited()
    req.types = ["doc"]
    with pytest.raises(HTTPException) as error:
        await route(req, db=None, student_id="student")
    assert error.value.status_code == 404
    guard.assert_awaited_once_with(None, "other", "student")
