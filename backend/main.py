from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import attachments, auth, chat, course, evaluate, generate, health, knowledge, path, profile, quiz, student_courses, sync, tutor
from app.core.config import settings
from app.core.database import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    Path(settings.VIDEO_OUTPUT_DIR).mkdir(parents=True, exist_ok=True)
    print("LearnTrack 后端已启动")
    yield
    print("LearnTrack 后端已关闭")


app = FastAPI(
    title="LearnTrack API",
    description="学径 — 个性化学习多智能体系统",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api", tags=["健康检查"])
app.include_router(auth.router, prefix="/api/auth", tags=["认证"])
app.include_router(attachments.router, prefix="/api/attachments", tags=["对话附件"])
app.include_router(chat.router, prefix="/api/chat", tags=["对话"])
app.include_router(profile.router, prefix="/api/profile", tags=["学习画像"])
app.include_router(generate.router, prefix="/api/generate", tags=["资源生成"])
app.include_router(path.router, prefix="/api/learning-path", tags=["学习路径"])
app.include_router(tutor.router, prefix="/api/tutor", tags=["智能辅导"])
app.include_router(evaluate.router, prefix="/api/evaluate", tags=["学习评估"])
app.include_router(knowledge.router, prefix="/api/knowledge", tags=["知识库"])
app.include_router(quiz.router, prefix="/api/quiz", tags=["习题"])
app.include_router(course.router, prefix="/api/course", tags=["课程进度"])
app.include_router(student_courses.router, prefix="/api/student-courses", tags=["我的课程"])
app.include_router(sync.router, prefix="/api/sync", tags=["跨设备续学"])

_video_dir = Path(settings.VIDEO_OUTPUT_DIR)
_video_dir.mkdir(parents=True, exist_ok=True)
app.mount("/api/media/videos", StaticFiles(directory=str(_video_dir)), name="tutor-videos")


@app.get("/")
async def root():
    return {"name": "LearnTrack API", "version": "0.1.0", "docs": "/docs"}


if __name__ == "__main__":
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
