import json
import pytest
import pytest_asyncio
import uuid
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.core.database import async_session, init_db
from app.models.models import LearningPath, QuizRecord
from app.services.review_service import sm2_next
from app.core.llm import BaseLLMClient, FailoverLLMClient
from app.agents.path_planner import _parse_steps
from app.services.dag_service import dag_to_path_steps
from app.services.visual_tutor_service import _normalize_visual
from main import app


@pytest_asyncio.fixture
async def client():
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data.get("status") == "ok"
    assert "multimodal" in data


@pytest.mark.asyncio
async def test_config_status_exposes_minimax_fields(client):
    resp = await client.get("/api/config/status")
    assert resp.status_code == 200
    data = resp.json()
    multimodal = data["multimodal"]
    assert "video_provider" in multimodal
    assert "video_provider_active" in multimodal
    assert "minimax_configured" in multimodal
    assert multimodal["minimax_base_url"] == settings.MINIMAX_BASE_URL
    assert multimodal["minimax_video_model"] == settings.MINIMAX_VIDEO_MODEL
    assert multimodal["minimax_video_resolution"] == settings.MINIMAX_VIDEO_RESOLUTION
    assert multimodal["minimax_video_duration"] == settings.MINIMAX_VIDEO_DURATION


@pytest.mark.asyncio
async def test_generate_types(client):
    resp = await client.get("/api/generate/types")
    assert resp.status_code == 200
    types = resp.json()["types"]
    assert len(types) >= 5
    ids = {t["id"] for t in types}
    assert {"doc", "mindmap", "quiz", "code", "video"}.issubset(ids)


@pytest.mark.asyncio
async def test_auth_register_login(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "test_a3_user", "password": "testpass123"},
    )
    if resp.status_code == 400:
        resp = await client.post(
            "/api/auth/login",
            json={"username": "test_a3_user", "password": "testpass123"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert "token" in data


@pytest.mark.asyncio
async def test_auth_register_login_with_password_over_bcrypt_limit(client):
    username = "test_long_password_user"
    password = "密碼" * 30  # 180 UTF-8 bytes; bcrypt accepts at most 72 bytes.

    resp = await client.post(
        "/api/auth/register",
        json={"username": username, "password": password},
    )
    if resp.status_code == 400:
        resp = await client.post(
            "/api/auth/login",
            json={"username": username, "password": password},
        )
    assert resp.status_code == 200
    assert "token" in resp.json()

    wrong_password = await client.post(
        "/api/auth/login",
        json={"username": username, "password": ("密碼" * 29) + "不同"},
    )
    assert wrong_password.status_code == 401


@pytest.mark.asyncio
async def test_create_and_list_my_course(client):
    username = "test_course_owner"
    password = "testpass123"
    auth = await client.post(
        "/api/auth/register",
        json={"username": username, "password": password},
    )
    if auth.status_code == 400:
        auth = await client.post(
            "/api/auth/login",
            json={"username": username, "password": password},
        )
    assert auth.status_code == 200
    headers = {"Authorization": f"Bearer {auth.json()['token']}"}

    course_name = "线性代数回归测试"
    created = await client.post(
        "/api/course/my-courses",
        json={"name": course_name},
        headers=headers,
    )
    assert created.status_code in {200, 400}

    courses = await client.get("/api/course/my-courses", headers=headers)
    assert courses.status_code == 200
    assert course_name in {course["id"] for course in courses.json()["courses"]}


@pytest.mark.asyncio
async def test_chat_attachment_upload(client):
    resp = await client.post(
        "/api/auth/register",
        json={"username": "test_mm_user", "password": "testpass123"},
    )
    if resp.status_code == 400:
        resp = await client.post(
            "/api/auth/login",
            json={"username": "test_mm_user", "password": "testpass123"},
        )
    assert resp.status_code == 200
    token = resp.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    session_resp = await client.post(
        "/api/chat/session",
        json={"title": "多模态测试"},
        headers=headers,
    )
    assert session_resp.status_code == 200
    session_id = session_resp.json()["session_id"]

    upload_resp = await client.post(
        "/api/attachments/upload",
        data={"session_id": session_id},
        files={"file": ("note.txt", b"linked list stack queue", "text/plain")},
        headers=headers,
    )
    assert upload_resp.status_code == 200
    attachment = upload_resp.json()["attachment"]
    assert attachment["kind"] == "document"
    assert attachment["status"] in {"indexed", "error"}


@pytest.mark.asyncio
async def test_chat_send(client, monkeypatch):
    # Keep the live provider path when configured, and exercise the same
    # HTTP/database path with deterministic tokens in an offline checkout.
    offline = not settings.configured_llm_providers()
    if offline:
        class OfflineClient:
            async def chat_json(self, *args, **kwargs):
                return {"intent": "chat"}

            async def chat_stream(self, message, **kwargs):
                assert message == "你好"
                yield "你好"
                yield "，同学"

        monkeypatch.setattr("app.api.chat.get_llm_client", OfflineClient)
        monkeypatch.setattr("app.agents.chat_supervisor.get_llm_client", OfflineClient)
        monkeypatch.setattr(settings, "ENABLE_KNOWLEDGE_RAG", False)

    resp = await client.post(
        "/api/auth/register",
        json={"username": "test_chat_user", "password": "testpass123"},
    )
    if resp.status_code == 400:
        resp = await client.post(
            "/api/auth/login",
            json={"username": "test_chat_user", "password": "testpass123"},
        )
    token = resp.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    session_resp = await client.post(
        "/api/chat/session",
        json={"title": "对话测试"},
        headers=headers,
    )
    session_id = session_resp.json()["session_id"]

    send_resp = await client.post(
        "/api/chat/send",
        json={"session_id": session_id, "message": "你好"},
        headers=headers,
        timeout=120.0,
    )
    assert send_resp.status_code == 200
    data = send_resp.json()
    assert len(data.get("reply", "")) > 0
    assert data.get("agent") != "session"
    if offline:
        assert data["reply"] == "你好，同学"


@pytest.mark.asyncio
async def test_chat_invalid_session(client):
    resp = await client.post(
        "/api/auth/login",
        json={"username": "test_chat_user", "password": "testpass123"},
    )
    if resp.status_code != 200:
        pytest.skip("需要先运行 test_chat_send 创建用户")
    headers = {"Authorization": f"Bearer {resp.json()['token']}"}
    send_resp = await client.post(
        "/api/chat/send",
        json={"session_id": "00000000-0000-0000-0000-000000000001", "message": "hi"},
        headers=headers,
    )
    data = send_resp.json()
    assert data.get("agent") == "session"
    assert "会话" in data.get("reply", "")


def test_resolve_video_provider_prefers_minimax(monkeypatch):
    original = {
        "MINIMAX_API_KEY": settings.MINIMAX_API_KEY,
        "MINIMAX_VIDEO_MODEL": settings.MINIMAX_VIDEO_MODEL,
        "QWEN_API_KEY": settings.QWEN_API_KEY,
        "WAN_VIDEO_MODEL": settings.WAN_VIDEO_MODEL,
        "ARK_API_KEY": settings.ARK_API_KEY,
        "DOUBAO_VIDEO_MODEL": settings.DOUBAO_VIDEO_MODEL,
        "VIDEO_PROVIDER": settings.VIDEO_PROVIDER,
    }
    try:
        monkeypatch.setattr(settings, "MINIMAX_API_KEY", "minimax-test-key")
        monkeypatch.setattr(settings, "MINIMAX_VIDEO_MODEL", "MiniMax-Hailuo-2.3")
        monkeypatch.setattr(settings, "QWEN_API_KEY", "qwen-test-key")
        monkeypatch.setattr(settings, "WAN_VIDEO_MODEL", "wan2.6-t2v")
        monkeypatch.setattr(settings, "ARK_API_KEY", "ark-test-key")
        monkeypatch.setattr(settings, "DOUBAO_VIDEO_MODEL", "seedance-1")
        monkeypatch.setattr(settings, "VIDEO_PROVIDER", "auto")
        assert settings.resolve_video_provider() == "minimax"

        monkeypatch.setattr(settings, "VIDEO_PROVIDER", "minimax")
        assert settings.resolve_video_provider() == "minimax"

        monkeypatch.setattr(settings, "MINIMAX_API_KEY", "")
        assert settings.resolve_video_provider() == "unavailable"
    finally:
        for key, value in original.items():
            monkeypatch.setattr(settings, key, value)


async def _create_authenticated_session(client, prefix: str):
    username = f"{prefix}_{uuid.uuid4().hex[:10]}"
    auth = await client.post(
        "/api/auth/register",
        json={"username": username, "password": "testpass123"},
    )
    assert auth.status_code == 200
    token = auth.json()["token"]
    student_id = auth.json()["student_id"]
    headers = {"Authorization": f"Bearer {token}"}
    session = await client.post("/api/chat/session", json={"title": "续学测试"}, headers=headers)
    assert session.status_code == 200
    return headers, student_id, session.json()["session_id"]


@pytest.mark.asyncio
async def test_new_session_overview_endpoints_return_real_empty_states(client):
    headers, _, session_id = await _create_authenticated_session(client, "overview")

    profile = await client.get(f"/api/profile/{session_id}", headers=headers)
    evidence = await client.get(f"/api/generate/evidence/{session_id}", headers=headers)
    path = await client.get(f"/api/learning-path/{session_id}", headers=headers)

    assert profile.status_code == 200
    assert profile.json()["completeness"] == 0
    assert all(value == "" for value in profile.json()["dimensions"].values())
    assert evidence.status_code == 200
    assert evidence.json()["resource_count"] == 0
    assert path.status_code == 200
    assert path.json()["path"] == []


@pytest.mark.asyncio
async def test_tutor_capabilities_report_actual_services(client):
    headers, _, _ = await _create_authenticated_session(client, "tutor_caps")
    response = await client.get("/api/tutor/capabilities", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert set(data["modes"]) == {"text", "visual", "video"}
    assert isinstance(data["modes"]["text"]["enabled"], bool)
    assert isinstance(data["knowledge"]["chunk_count"], int)


@pytest.mark.asyncio
async def test_today_plan_and_step_completion(client):
    headers, student_id, session_id = await _create_authenticated_session(client, "today")
    path_id = str(uuid.uuid4())
    async with async_session() as db:
        db.add(
            LearningPath(
                id=path_id,
                session_id=session_id,
                student_id=student_id,
                path_data={
                    "steps": [
                        {"step": 1, "topic": "数组", "resource_type": "讲义", "completed": True},
                        {"step": 2, "topic": "链表", "resource_type": "视频"},
                        {"step": 3, "topic": "栈", "resource_type": "习题"},
                    ]
                },
                progress=1,
            )
        )
        db.add(
            QuizRecord(
                id=str(uuid.uuid4()),
                student_id=student_id,
                session_id=session_id,
                topic="链表指针",
                is_correct=0,
            )
        )
        await db.commit()

    today = await client.get(f"/api/learning-path/{session_id}/today", headers=headers)
    assert today.status_code == 200
    data = today.json()
    assert [task["title"] for task in data["tasks"]] == ["链表", "栈"]
    assert data["review_topics"] == ["链表指针"]
    assert data["completed"] == 1
    assert data["total"] == 3

    complete = await client.put(f"/api/learning-path/{session_id}/step/2", headers=headers)
    assert complete.status_code == 200
    assert complete.json()["progress"] == 2

    missing = await client.put(f"/api/learning-path/{session_id}/step/99", headers=headers)
    assert missing.status_code == 404


@pytest.mark.asyncio
async def test_cross_device_sync_detects_conflict(client):
    headers, _, session_id = await _create_authenticated_session(client, "sync")
    initial = await client.get("/api/sync/state", headers=headers)
    assert initial.status_code == 200
    assert initial.json()["revision"] == 0

    phone = await client.put(
        "/api/sync/state",
        headers=headers,
        json={
            "base_revision": 0,
            "device_id": "phone-a",
            "state": {"session_id": session_id, "current_tab": 3, "path_step": 2},
        },
    )
    assert phone.status_code == 200
    assert phone.json()["revision"] == 1

    stale_tablet = await client.put(
        "/api/sync/state",
        headers=headers,
        json={
            "base_revision": 0,
            "device_id": "tablet-b",
            "state": {"session_id": session_id, "current_tab": 0},
        },
    )
    assert stale_tablet.status_code == 409
    assert stale_tablet.json()["detail"]["server"]["state"]["path_step"] == 2

    invalid = await client.put(
        "/api/sync/state",
        headers=headers,
        json={"base_revision": 1, "state": {"token": "must-not-sync"}},
    )
    assert invalid.status_code == 422


def test_sm2_interval_progression_and_failure_reset():
    repetitions, interval, ease = sm2_next(4, 0, 0, 2.5)
    assert (repetitions, interval) == (1, 1)
    repetitions, interval, ease = sm2_next(4, repetitions, interval, ease)
    assert (repetitions, interval) == (2, 6)
    repetitions, interval, ease = sm2_next(4, repetitions, interval, ease)
    assert repetitions == 3
    assert interval >= 14
    repetitions, interval, ease = sm2_next(2, repetitions, interval, ease)
    assert (repetitions, interval) == (0, 1)
    assert ease >= 1.3


@pytest.mark.asyncio
async def test_quiz_record_creates_review_schedule(client):
    headers, _, session_id = await _create_authenticated_session(client, "review")
    recorded = await client.post(
        "/api/quiz/record",
        headers=headers,
        json={
            "session_id": session_id,
            "topic": "二叉树遍历",
            "question": "前序遍历顺序？",
            "student_answer": "根左右",
            "correct_answer": "根左右",
            "is_correct": True,
        },
    )
    assert recorded.status_code == 200
    assert recorded.json()["next_review_at"]

    due = await client.get(f"/api/quiz/reviews/due?session_id={session_id}", headers=headers)
    assert due.status_code == 200
    assert due.json()["reviews"] == []


class _TestLLM(BaseLLMClient):
    def __init__(self, name: str, response: str = "", error: Exception | None = None):
        self.name = name
        self.response = response
        self.error = error
        self.calls = 0

    async def check_connection(self, timeout: float = 15.0):
        return self.error is None, self.name

    async def chat(self, message: str, system: str = "") -> str:
        self.calls += 1
        if self.error:
            raise self.error
        return self.response


@pytest.mark.asyncio
async def test_real_provider_failover_uses_next_configured_model():
    primary = _TestLLM("primary", error=RuntimeError("provider down"))
    secondary = _TestLLM("secondary", response="真实模型结果")
    client = FailoverLLMClient([primary, secondary])
    assert await client.chat("问题") == "真实模型结果"
    assert primary.calls == 1
    assert secondary.calls == 1


@pytest.mark.asyncio
async def test_real_provider_failover_reports_all_failures():
    client = FailoverLLMClient([
        _TestLLM("a", error=RuntimeError("timeout")),
        _TestLLM("b", error=RuntimeError("unauthorized")),
    ])
    with pytest.raises(RuntimeError, match="a: timeout.*b: unauthorized"):
        await client.chat("问题")


def test_path_parser_rejects_template_shaped_incomplete_output():
    with pytest.raises(ValueError, match="7 个步骤"):
        _parse_steps('[{"topic":"基础概念"}]')


def test_dag_path_keeps_prerequisites_before_target(tmp_path, monkeypatch):
    course = "测试课程"
    course_dir = tmp_path / course
    course_dir.mkdir()
    (course_dir / "knowledge_dag.json").write_text(
        json.dumps(
            {
                "nodes": [
                    {"id": "base", "title": "基础"},
                    {"id": "middle", "title": "中间知识"},
                    {"id": "target", "title": "目标算法"},
                ],
                "edges": [
                    {"from": "base", "to": "middle"},
                    {"from": "middle", "to": "target"},
                ],
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(settings, "KNOWLEDGE_DIR", str(tmp_path))
    steps = dag_to_path_steps("掌握目标算法", {}, course, days=3)
    assert [step["dag_node"] for step in steps] == ["base", "middle", "target"]


def test_visual_normalizer_rejects_missing_real_panels():
    with pytest.raises(ValueError, match="缺少字段"):
        _normalize_visual({"title": "只有标题"}, "问题", "课程")
