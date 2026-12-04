import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.models.models import StudentCourse

router = APIRouter()


class CreateStudentCourseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)


async def _seed_default_courses(db: AsyncSession, student_id: str) -> list[StudentCourse]:
    rows = [
        StudentCourse(
            id=str(uuid.uuid4()),
            student_id=student_id,
            course_name=cid,
        )
        for cid in settings.course_catalog_ids
    ]
    for row in rows:
        db.add(row)
    await db.commit()
    result = await db.execute(
        select(StudentCourse)
        .where(StudentCourse.student_id == student_id)
        .order_by(StudentCourse.created_at.asc())
    )
    return list(result.scalars().all())


@router.get("/")
async def list_my_courses(
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    result = await db.execute(
        select(StudentCourse)
        .where(StudentCourse.student_id == student_id)
        .order_by(StudentCourse.created_at.asc())
    )
    rows = list(result.scalars().all())
    if not rows:
        rows = await _seed_default_courses(db, student_id)
    catalog = set(settings.course_catalog_ids)
    return {
        "courses": [
            {
                "id": r.course_name,
                "builtin": r.course_name in catalog,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("/")
async def create_my_course(
    req: CreateStudentCourseRequest,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    name = req.name.strip()
    if not name:
        raise HTTPException(400, "课程名称不能为空")

    existing = await db.execute(
        select(StudentCourse).where(
            StudentCourse.student_id == student_id,
            StudentCourse.course_name == name,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(400, "该课程已存在")

    row = StudentCourse(id=str(uuid.uuid4()), student_id=student_id, course_name=name)
    db.add(row)
    await db.commit()
    return {"id": name, "builtin": name in settings.course_catalog_ids}


@router.delete("/{course_name}")
async def delete_my_course(
    course_name: str,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    name = course_name.strip()
    result = await db.execute(
        select(StudentCourse).where(
            StudentCourse.student_id == student_id,
            StudentCourse.course_name == name,
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "课程不存在")

    await db.delete(row)
    await db.commit()
    return {"ok": True, "deleted": name}
