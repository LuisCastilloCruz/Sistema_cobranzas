# app/api/routes/dashboard.py
from __future__ import annotations

import logging
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from typing import Literal
from pydantic import BaseModel, EmailStr
from app.core.deps import get_db
from app.schemas.dashboard import DashboardSummaryResponse
from app.services.dashboard_service import get_dashboard_summary, get_dashboard_drilldown, get_dashboard_banks_ranking
from app.services.mailer import send_email_smtp  # <-- ajusta la ruta si tu servicio está en otro lado

log = logging.getLogger("app.dashboard")

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(
    range: Literal["week", "month"] = Query(default="week"),
    db: Session = Depends(get_db),
):
    log.info("➡️  /dashboard/summary range=%s", range)
    try:
        result = get_dashboard_summary(db, range_=range)
        log.info("✅ summary OK: keys=%s", list(result.keys()))
        return result
    except Exception as e:
        log.exception("💥 dashboard_summary FAILED range=%s", range)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/drilldown")
def dashboard_drilldown(
    metric: Literal["saldoTotal", "vencidas", "porVencer", "vencenHoy", "recuperadoMes"] = Query(...),
    limit: int = Query(default=80, ge=1, le=300),
    db: Session = Depends(get_db),
):
    log.info("➡️  /dashboard/drilldown metric=%s limit=%s", metric, limit)
    try:
        return get_dashboard_drilldown(db, metric=metric, limit=limit)
    except Exception as e:
        log.exception("💥 dashboard_drilldown FAILED metric=%s", metric)
        raise HTTPException(status_code=500, detail=str(e))
    
@router.get("/banks")
def dashboard_banks(
    metric: Literal["ingresos", "saldo"] = Query(default="ingresos"),
    scope: Literal["all", "month"] = Query(default="month"),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    log.info("➡️  /dashboard/banks metric=%s scope=%s limit=%s", metric, scope, limit)
    try:
        return get_dashboard_banks_ranking(db, metric=metric, scope=scope, limit=limit)
    except Exception as e:
        log.exception("💥 dashboard_banks FAILED")
        raise HTTPException(status_code=500, detail=str(e))
    
    
    


class SendEmailRequest(BaseModel):
    to: EmailStr
    subject: str
    body_text: str
    body_html: str | None = None


@router.post("/send-email")
def dashboard_send_email(payload: SendEmailRequest, db: Session = Depends(get_db)):
    try:
        send_email_smtp(
            db,
            to_emails=[payload.to],
            subject=payload.subject,
            body_text=payload.body_text,
            body_html=payload.body_html,
        )
        return {"ok": True}
    except ValueError as e:
        # Errores por config SMTP incompleta/no habilitado
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error enviando correo: {str(e)}")