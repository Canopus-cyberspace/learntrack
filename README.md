# LearnTrack

团队开发的文档问答和学习助手。FastAPI 后端通过 ChromaDB 检索文档片段及页码，用异步任务执行课程生成、检索与审核，通过 SSE 向 React 前端流式返回结果。课程和任务状态保存在 SQLite。

## 本地运行

进入 `backend`，创建 Python 虚拟环境并运行 `python -m pip install -r requirements.txt`。将 `.env.example` 复制为 `.env`，按所用服务设置 API 凭据和自生成的 `JWT_SECRET_KEY`，然后运行 `python main.py`。后端测试使用 `python -m pytest`。

另开终端进入 `web`，运行 `npm ci` 和 `npm run dev`。如需修改后端地址，将前端的 `.env.example` 复制为 `.env` 后设置 API 地址。
