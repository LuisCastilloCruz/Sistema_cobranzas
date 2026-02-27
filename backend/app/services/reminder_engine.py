import re
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.account_receivable import AccountReceivable
from app.models.client import Client
from app.models.email_template import EmailTemplate
from app.models.email_notification_log import EmailNotificationLog

from app.services.mailer import send_email_smtp
from app.services.email_recipients import parse_email_list

USER_ID = 1


def _money(v: Optional[Decimal]) -> str:
    if v is None:
        return "0.00"
    try:
        return f"{Decimal(v):,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")
    except Exception:
        return str(v)


def _doc_label(ar: AccountReceivable) -> str:
    return (ar.nro_letra_factura or ar.nro_unico or f"AR#{ar.id}").strip()


def _safe_str(x: Optional[str]) -> str:
    return (x or "").strip()





def _get_client_primary_email(c: Optional[Client]) -> Optional[str]:
    if not c:
        return None

    # 1) JSON emails.primary
    try:
        if isinstance(c.emails, dict):
            primary = _safe_str(c.emails.get("primary"))
            if primary and "@" in primary and "." in primary:
                return primary
    except Exception:
        pass

    # 2) fallback email_raw (primer token)
    raw = _safe_str(getattr(c, "email_raw", None))
    if raw:
        # separa por coma/;/saltos
        parts = re.split(r"[,\n;\t]+", raw)
        for p in parts:
            e = _safe_str(p).lower().replace(" ", "")
            if e and "@" in e and "." in e:
                return e

    return None


def _get_client_emails(c: Optional[Client]) -> List[str]:
    """
    ✅ Ahora: SOLO devuelve 1 correo (primary)
    """
    e = _get_client_primary_email(c)
    return [e] if e else []


def _render_template(text: str, ctx: Dict[str, str]) -> str:
    out = text or ""
    for k, v in ctx.items():
        out = out.replace("{{" + k + "}}", v)
    return out


def get_or_create_template(db: Session) -> EmailTemplate:
    tpl = db.query(EmailTemplate).filter(EmailTemplate.userId == USER_ID).first()
    if not tpl:
        tpl = EmailTemplate(userId=USER_ID)
        db.add(tpl)
        db.commit()
        db.refresh(tpl)
    return tpl


def _last_sent(db: Session, ar_id: int, notif_type: str) -> Optional[datetime]:
    row = (
        db.query(EmailNotificationLog)
        .filter(
            EmailNotificationLog.userId == USER_ID,
            EmailNotificationLog.accountReceivableId == ar_id,
            EmailNotificationLog.notifType == notif_type,
        )
        .order_by(desc(EmailNotificationLog.sentAt))
        .first()
    )
    return row.sentAt if row else None


def _should_send(db: Session, ar_id: int, notif_type: str, repeat_days: int) -> bool:
    last = _last_sent(db, ar_id, notif_type)
    if not last:
        return True
    return (datetime.utcnow() - last.replace(tzinfo=None)) >= timedelta(days=repeat_days)


def _is_manual_paid_or_void(ar: AccountReceivable) -> bool:
    st = (_safe_str(ar.estado)).lower()
    return st in ("pagado", "anulado")


def classify(ar: AccountReceivable, tpl: EmailTemplate, today: date) -> Optional[Tuple[str, int]]:
    """
    return (notifType, diffDays)
      - SOON: 1..soonDays
      - OVERDUE: <=0
      - None: no enviar
    """
    if _is_manual_paid_or_void(ar):
        return None
    if not ar.vencimiento:
        return None

    diff = (ar.vencimiento - today).days

    if diff <= 0:
        if tpl.sendOverdue:
            return ("OVERDUE", diff)
        return None

    if diff <= int(tpl.soonDays or 7):
        return ("SOON", diff)

    return None


def run_reminders_once(db: Session) -> Dict[str, int]:
    """
    Ejecuta 1 ciclo: busca AR, decide envíos, manda correos, loguea.
    """
    tpl = get_or_create_template(db)
    if not tpl.enabled:
        return {"checked": 0, "sent": 0, "skipped": 0, "errors": 0}

    today = date.today()

    q = (
        db.query(AccountReceivable)
        .filter(AccountReceivable.vencimiento.isnot(None))
        .order_by(AccountReceivable.vencimiento.asc())
    )
    items = q.all()

    checked = 0
    sent = 0
    skipped = 0
    errors = 0

    # ✅ CC/BCC globales desde plantilla (se aplican a todos los recordatorios)
    cc_emails = parse_email_list(getattr(tpl, "ccEmails", None))
    bcc_emails = parse_email_list(getattr(tpl, "bccEmails", None))

    for ar in items:
        checked += 1
        cls = classify(ar, tpl, today)
        if not cls:
            skipped += 1
            continue

        notif_type, diff = cls
        repeat_days = int(tpl.soonRepeatDays if notif_type == "SOON" else tpl.overdueRepeatDays)

        if not _should_send(db, ar.id, notif_type, repeat_days):
            skipped += 1
            continue

        client = None
        if ar.client_id:
            client = db.query(Client).filter(Client.id == ar.client_id).first()

        to_emails = _get_client_emails(client)
        if not to_emails:
            skipped += 1
            continue
        
        
        doc_raw = (_safe_str(ar.nro_letra_factura) or "").strip()
        tipo_doc = "FACTURA" if doc_raw[:1].upper() == "F" else "LETRA"


        ctx = {
            "cliente": _safe_str(ar.nombre_aceptante) or (_safe_str(client.razon_social) if client else "Cliente"),
            "doc": _doc_label(ar),
            "tipo_doc": tipo_doc,   # ✅ NUEVO
            "vencimiento": str(ar.vencimiento),
            "importe": _money(ar.importe),
            "saldo": _money(ar.saldo if ar.saldo is not None else ar.importe),
            "moneda": _safe_str(ar.moneda) or "",
            "banco": _safe_str(ar.banco) or "",
            "empresa": _safe_str(tpl.companyName) or "Mi Empresa",
            "dias": str(diff),
            "unico": _safe_str(ar.nro_unico) or str(ar.id),

        }

        if notif_type == "SOON":
            subject = _render_template(tpl.subjectSoon, ctx)
            body_text = _render_template(tpl.bodyTextSoon, ctx)
            body_html = _render_template(tpl.bodyHtmlSoon or "", ctx) if tpl.bodyHtmlSoon else None
        else:
            subject = _render_template(tpl.subjectOverdue, ctx)
            body_text = _render_template(tpl.bodyTextOverdue, ctx)
            body_html = _render_template(tpl.bodyHtmlOverdue or "", ctx) if tpl.bodyHtmlOverdue else None

        try:
            send_email_smtp(
                db,
                to_emails=to_emails,
                subject=subject,
                body_text=body_text,
                body_html=body_html,
                cc_emails=cc_emails,
                bcc_emails=bcc_emails,
            )

            log = EmailNotificationLog(
                userId=USER_ID,
                accountReceivableId=ar.id,
                notifType=notif_type,
                toEmails={"to": to_emails, "cc": cc_emails, "bcc": bcc_emails},
                subject=subject[:255],
            )
            db.add(log)
            db.commit()
            sent += 1
        except Exception:
            db.rollback()
            errors += 1

    return {"checked": checked, "sent": sent, "skipped": skipped, "errors": errors}