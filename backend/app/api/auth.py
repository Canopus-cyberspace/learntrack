import uuid
import base64
import hashlib

import bcrypt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import create_token, get_current_student, require_auth
from app.core.database import get_db
from app.models.models import Student

router = APIRouter()


def _password_bytes(password: str) -> bytes:
    """Return a bcrypt-safe representation without silently truncating input."""
    raw = password.encode("utf-8")
    if len(raw) <= 72:
        return raw
    return b"sha256$" + base64.b64encode(hashlib.sha256(raw).digest())


class AuthRequest(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    password: str = Field(min_length=4, max_length=128)


@router.post("/register")
async def register(req: AuthRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(Student).where(Student.username == req.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="用户名已存在")

    student = Student(
        id=str(uuid.uuid4()),
        username=req.username,
        display_name=req.username,
        password_hash=bcrypt.hashpw(_password_bytes(req.password), bcrypt.gensalt()).decode(),
    )
    db.add(student)
    await db.commit()

    return {
        "token": create_token(student.id),
        "student_id": student.id,
        "username": student.username,
    }


@router.post("/login")
async def login(req: AuthRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Student).where(Student.username == req.username))
    student = result.scalar_one_or_none()
    if not student or not bcrypt.checkpw(
        _password_bytes(req.password), student.password_hash.encode()
    ):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    return {
        "token": create_token(student.id),
        "student_id": student.id,
        "username": student.username,
    }


@router.get("/me")
async def me(
    db: AsyncSession = Depends(get_db),
    student_id: str | None = Depends(get_current_student),
):
    if not student_id:
        raise HTTPException(status_code=401, detail="未登录")

    result = await db.execute(select(Student).where(Student.id == student_id))
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="用户不存在")

    return {
        "student_id": student.id,
        "username": student.username,
        "display_name": student.display_name,
    }


@router.post("/logout")
async def logout(_: str = Depends(require_auth)):
    return {"ok": True}
