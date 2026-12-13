# LearnTrack

团队开发的文档问答和学习助手。FastAPI 后端通过 ChromaDB 检索文档片段及页码，用异步任务执行课程生成、检索与审核，通过 SSE 向 React 前端流式返回结果。课程和任务状态保存在 SQLite。

## 资料生成链路

[入口](backend/app/api/generate.py)在返回流式响应前核验会话归属，并拒绝重复的资源类型。[调度器](backend/app/agents/orchestrator.py)在线程中按课程检索一次 Top 3，文档和习题取前两段构造提示，审阅与视频复用完整结果。未命中时也复用空结果，避免重新发起无课程过滤的查询。

- 同步接口按请求顺序返回。SSE 按完成顺序发送 `resource_done`，先完成的资料无需等待排在前面的视频。
- 每类资源使用独立数据库会话。任务失败或客户端断开时，取消并等待其余任务退出，已提交的资料保留。取消无法撤销已发给外部服务的请求。
- [调度回归](backend/tests/test_generation.py)通过事件控制快慢任务顺序，覆盖在 ASGI 发送期间断开、失败清理、空检索、课程隔离和重复请求项。进入 backend 运行 `python -m pytest -q tests/test_generation.py`，无需模型密钥。完整测试中的聊天用例在未配置模型时使用离线替身。

## 本地运行

进入 `backend`，创建 Python 虚拟环境并运行 `python -m pip install -r requirements.txt`。将 `.env.example` 复制为 `.env`，按所用服务设置 API 凭据和自生成的 `JWT_SECRET_KEY`，然后运行 `python main.py`。后端测试使用 `python -m pytest`。

另开终端进入 `web`，运行 `npm ci` 和 `npm run dev`。如需修改后端地址，将前端的 `.env.example` 复制为 `.env` 后设置 API 地址。
