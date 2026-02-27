from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.email_templates import EmailTemplateOut, EmailTemplateUpdate, PreviewRequest
from app.models.account_receivable import AccountReceivable
from app.models.client import Client

from app.services.reminder_engine import (
    get_or_create_template,
    _render_template,
    _money,
    _doc_label,
    _safe_str,
    _get_client_emails,
)

from app.services.reminder_scheduler import reschedule_from_db
from app.services.email_recipients import parse_email_list

router = APIRouter(prefix="/email-templates", tags=["email-templates"])


def _clamp_int(v, lo: int, hi: int, fallback: int) -> int:
    try:
        x = int(v)
    except Exception:
        return fallback
    if x < lo:
        return lo
    if x > hi:
        return hi
    return x


@router.get("", response_model=EmailTemplateOut)
def get_tpl(db: Session = Depends(get_db)):
    tpl = get_or_create_template(db)
    return tpl


@router.put("", response_model=EmailTemplateOut)
def update_tpl(payload: EmailTemplateUpdate, db: Session = Depends(get_db)):
    tpl = get_or_create_template(db)
    data = payload.dict(exclude_unset=True)

    # ✅ clamps importantes (evita valores inválidos)
    if "soonDays" in data:
        data["soonDays"] = _clamp_int(data["soonDays"], 1, 60, tpl.soonDays or 7)
    if "overdueRepeatDays" in data:
        data["overdueRepeatDays"] = _clamp_int(data["overdueRepeatDays"], 1, 60, tpl.overdueRepeatDays or 3)
    if "soonRepeatDays" in data:
        data["soonRepeatDays"] = _clamp_int(data["soonRepeatDays"], 1, 60, tpl.soonRepeatDays or 7)

    # ✅ hora diaria
    if "sendHour" in data:
        data["sendHour"] = _clamp_int(data["sendHour"], 0, 23, getattr(tpl, "sendHour", 6) or 6)
    if "sendMinute" in data:
        data["sendMinute"] = _clamp_int(data["sendMinute"], 0, 59, getattr(tpl, "sendMinute", 0) or 0)

    # ✅ normaliza cc/bcc: guarda string limpio (con coma) o None
    if "ccEmails" in data:
        cc_list = parse_email_list(data.get("ccEmails"))
        data["ccEmails"] = ", ".join(cc_list) if cc_list else None

    if "bccEmails" in data:
        bcc_list = parse_email_list(data.get("bccEmails"))
        data["bccEmails"] = ", ".join(bcc_list) if bcc_list else None

    for k, v in data.items():
        setattr(tpl, k, v)

    db.add(tpl)
    db.commit()
    db.refresh(tpl)

    # reprogramar APScheduler con la nueva hora
    try:
        reschedule_from_db()
    except Exception:
        pass

    return tpl


@router.post("/preview")
def preview(payload: PreviewRequest, db: Session = Depends(get_db)):
    tpl = get_or_create_template(db)

    ar = db.query(AccountReceivable).filter(AccountReceivable.id == payload.accountReceivableId).first()
    if not ar:
        raise HTTPException(status_code=404, detail="Cuenta por cobrar no existe")

    client = db.query(Client).filter(Client.id == ar.client_id).first() if ar.client_id else None
    doc_raw = (_safe_str(ar.nro_letra_factura) or "").strip()
    tipo_doc = "FACTURA" if doc_raw[:1].upper() == "F" else "LETRA"
    
    ctx = {
        "cliente": _safe_str(ar.nombre_aceptante) or (_safe_str(client.razon_social) if client else "Cliente"),
        "doc": _doc_label(ar),
        "tipo_doc": tipo_doc,   # ✅ NUEVO
        "vencimiento": str(ar.vencimiento) if ar.vencimiento else "",
        "importe": _money(ar.importe),
        "saldo": _money(ar.saldo if ar.saldo is not None else ar.importe),
        "moneda": _safe_str(ar.moneda) or "",
        "banco": _safe_str(ar.banco) or "",
        "empresa": _safe_str(tpl.companyName) or "Mi Empresa",
        "dias": "",
        "unico": _safe_str(ar.nro_unico) or str(ar.id),

    }

    notif = (payload.notifType or "").strip().upper()
    if notif not in ("SOON", "OVERDUE"):
        raise HTTPException(status_code=400, detail="notifType debe ser SOON u OVERDUE")

    if notif == "SOON":
        subject = _render_template(tpl.subjectSoon, ctx)
        text = _render_template(tpl.bodyTextSoon, ctx)
        html = _render_template(tpl.bodyHtmlSoon or "", ctx) if tpl.bodyHtmlSoon else None
    else:
        subject = _render_template(tpl.subjectOverdue, ctx)
        text = _render_template(tpl.bodyTextOverdue, ctx)
        html = _render_template(tpl.bodyHtmlOverdue or "", ctx) if tpl.bodyHtmlOverdue else None

    to_emails = _get_client_emails(client)

    # ✅ NUEVO
    cc = parse_email_list(getattr(tpl, "ccEmails", None))
    bcc = parse_email_list(getattr(tpl, "bccEmails", None))

    return {
        "to": to_emails,
        "cc": cc,
        "bcc": bcc,
        "subject": subject,
        "text": text,
        "html": html,
    }