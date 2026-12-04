import uuid



from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel

from sqlalchemy import select

from sqlalchemy.ext.asyncio import AsyncSession



from app.agents.assessment_agent import (

    build_assessment_context,

    generate_report,

    score_dimensions,

)

from app.core.auth import require_auth

from app.core.config import settings

from app.core.database import get_db
from app.core.session_guard import require_session

from app.models.models import Evaluation



router = APIRouter()





class EvaluateRequest(BaseModel):

    session_id: str





@router.post("/comprehensive")

async def comprehensive_evaluate(

    req: EvaluateRequest,

    db: AsyncSession = Depends(get_db),

    student_id: str = Depends(require_auth),

):

    if not settings.ENABLE_EVALUATION:

        raise HTTPException(503, "学习评估模块已关闭")

    await require_session(db, req.session_id, student_id)

    ctx = await build_assessment_context(req.session_id, student_id, db)

    dimensions = score_dimensions(ctx)

    report_text = await generate_report(ctx)



    row = Evaluation(

        id=str(uuid.uuid4()),

        session_id=req.session_id,

        student_id=student_id,

        report_data={

            "completeness": ctx["completeness"],

            "summary": report_text,

            "dimensions": dimensions,

            "stats": {

                "chat_count": ctx["chat_count"],

                "resource_count": ctx["resource_count"],

                "path_progress": ctx["path_progress"],

                "path_total": ctx["path_total"],

                "quiz_total": ctx["quiz_total"],

                "quiz_accuracy": ctx["quiz_accuracy"],

                "quiz_accuracy": ctx["quiz_accuracy"],

                "weak_points": ctx["weak_points"],

            },

        },

    )

    db.add(row)

    await db.commit()



    return {"evaluation_id": row.id, **row.report_data}





@router.get("/history/{session_id}")

async def evaluation_history(

    session_id: str,

    db: AsyncSession = Depends(get_db),

    student_id: str = Depends(require_auth),

):

    await require_session(db, session_id, student_id)

    result = await db.execute(
        select(Evaluation)
        .where(Evaluation.session_id == session_id, Evaluation.student_id == student_id)
        .order_by(Evaluation.created_at.desc())
    )

    rows = result.scalars().all()

    return {"history": [{"id": r.id, **r.report_data} for r in rows]}


