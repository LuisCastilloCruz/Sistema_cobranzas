import unicodedata
import logging
import re
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Tuple, Any

from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.account_receivable import AccountReceivable
from app.models.client import Client
from app.models.email_template import EmailTemplate
from app.models.email_notification_log import EmailNotificationLog

from app.services.mailer import send_email_smtp
from app.services.email_recipients import parse_email_list

USER_ID = 1

logger = logging.getLogger("reminder_engine")


def _normalize_obs_text(value: Optional[str]) -> str:
    if not value:
        return ""

    text = str(value).strip().upper()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"\s+", " ", text)
    return text


def _get_observation_text(ar: AccountReceivable) -> str:
    candidates = [
        getattr(ar, "observaciones", None),
        getattr(ar, "obs", None),
        getattr(ar, "observacion", None),
    ]
    for val in candidates:
        if val and str(val).strip():
            return str(val).strip()
    return ""


def _should_skip_by_observation(ar: AccountReceivable) -> bool:
    obs_raw = _get_observation_text(ar)
    obs = _normalize_obs_text(obs_raw)

    if not obs:
        return False

    blocked_patterns = [
        "DEBEMOS PAGAR NOSOTROS",
    ]

    return any(pattern in obs for pattern in blocked_patterns)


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

    primary_email = _safe_str(getattr(c, "primary_email", None))
    if primary_email and "@" in primary_email and "." in primary_email:
        return primary_email.lower()

    try:
        if isinstance(c.emails, dict):
            primary = _safe_str(c.emails.get("primary"))
            if primary and "@" in primary and "." in primary:
                return primary.lower()
    except Exception:
        logger.exception(
            "[client_email] error leyendo c.emails dict client_id=%s",
            getattr(c, "id", None),
        )

    raw = _safe_str(getattr(c, "email_raw", None))
    if raw:
        parts = re.split(r"[,\n;\t]+", raw)
        for p in parts:
            e = _safe_str(p).lower().replace(" ", "")
            if e and "@" in e and "." in e:
                return e

    return None


def _get_client_emails(c: Optional[Client]) -> List[str]:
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
        logger.warning("[template] no existe template userId=%s, creando uno nuevo", USER_ID)
        tpl = EmailTemplate(userId=USER_ID)
        db.add(tpl)
        db.commit()
        db.refresh(tpl)
        logger.info("[template] template creado id=%s userId=%s", tpl.id, tpl.userId)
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
        logger.debug("[cooldown] ar_id=%s notif=%s => nunca enviado, sí enviar", ar_id, notif_type)
        return True

    delta = datetime.utcnow() - last.replace(tzinfo=None)
    allowed = delta >= timedelta(days=repeat_days)

    logger.info(
        "[cooldown] ar_id=%s notif=%s last_sent=%s delta_days=%.4f repeat_days=%s allowed=%s",
        ar_id,
        notif_type,
        last,
        delta.total_seconds() / 86400,
        repeat_days,
        allowed,
    )
    return allowed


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
    if _should_skip_by_observation(ar):
        logger.info(
            "[classify.skip] ar_id=%s motivo=observacion_bloqueada observacion=%s",
            ar.id,
            _get_observation_text(ar),
        )
        return None

    if _is_manual_paid_or_void(ar):
        logger.info(
            "[classify.skip] ar_id=%s motivo=estado_manual_bloqueado estado=%s",
            ar.id,
            ar.estado,
        )
        return None

    if not ar.vencimiento:
        logger.info(
            "[classify.skip] ar_id=%s motivo=sin_vencimiento",
            ar.id,
        )
        return None

    saldo = ar.saldo if ar.saldo is not None else ar.importe
    saldo_num = Decimal(str(saldo or 0))

    if saldo_num <= 0:
        logger.info(
            "[classify.skip] ar_id=%s motivo=saldo_no_positivo saldo=%s",
            ar.id,
            saldo_num,
        )
        return None

    diff = (ar.vencimiento - today).days

    if diff <= 0:
        if tpl.sendOverdue:
            logger.info(
                "[classify.ok] ar_id=%s notif=OVERDUE diff=%s vencimiento=%s saldo=%s",
                ar.id,
                diff,
                ar.vencimiento,
                saldo_num,
            )
            return ("OVERDUE", diff)

        logger.info(
            "[classify.skip] ar_id=%s motivo=vencido_pero_sendOverdue_false diff=%s",
            ar.id,
            diff,
        )
        return None

    soon_days = int(tpl.soonDays or 7)
    if diff <= soon_days:
        logger.info(
            "[classify.ok] ar_id=%s notif=SOON diff=%s soon_days=%s vencimiento=%s saldo=%s",
            ar.id,
            diff,
            soon_days,
            ar.vencimiento,
            saldo_num,
        )
        return ("SOON", diff)

    logger.info(
        "[classify.skip] ar_id=%s motivo=fuera_rango_soon diff=%s soon_days=%s vencimiento=%s",
        ar.id,
        diff,
        soon_days,
        ar.vencimiento,
    )
    return None


def _tipo_doc(ar: AccountReceivable) -> str:
    doc_raw = (_safe_str(ar.nro_letra_factura) or "").strip()
    return "FACTURA" if doc_raw[:1].upper() == "F" else "LETRA"


def _build_banks_summary(docs: List[AccountReceivable]) -> Tuple[str, str]:
    counts: Dict[str, int] = {}

    for ar in docs:
        bank = _safe_str(getattr(ar, "banco", None)) or "SIN BANCO"
        counts[bank] = counts.get(bank, 0) + 1

    banks_sorted = sorted(counts.items(), key=lambda x: x[0].lower())

    banks_only = ", ".join(bank for bank, _ in banks_sorted) if banks_sorted else "-"
    banks_with_count = " | ".join(f"{bank} ({qty})" for bank, qty in banks_sorted) if banks_sorted else "-"

    return banks_only, banks_with_count


def _build_group_subject(
    tpl: EmailTemplate,
    notif_type: str,
    client_name: str,
    docs_count: int,
    total_saldo: Decimal,
    banks_only: str,
) -> str:
    if notif_type == "SOON":
        base = _safe_str(getattr(tpl, "subjectSoon", None)) or "Aviso: documentos próximos a vencer"
    else:
        base = _safe_str(getattr(tpl, "subjectOverdue", None)) or "Aviso: documentos vencidos"

    return (
        f"{base} | {client_name} | {docs_count} documento(s) | "
        f"Bancos: {banks_only} | Saldo S/ {_money(total_saldo)}"
    )


def _build_group_body_text(
    tpl: EmailTemplate,
    notif_type: str,
    client_name: str,
    docs: List[AccountReceivable],
) -> str:
    company = _safe_str(getattr(tpl, "companyName", None)) or "Mi Empresa"

    total_saldo = Decimal("0.00")
    rows: List[str] = []

    docs_sorted = sorted(
        docs,
        key=lambda x: (
            x.vencimiento or date.max,
            x.id or 0,
        )
    )

    for i, ar in enumerate(docs_sorted, start=1):
        saldo = ar.saldo if ar.saldo is not None else ar.importe or Decimal("0.00")
        saldo = Decimal(str(saldo or 0))
        total_saldo += saldo

        rows.append(
            f"{i}. {_doc_label(ar)} | "
            f"Único: {_safe_str(ar.nro_unico) or '-'} | "
            f"Vence: {ar.vencimiento or '-'} | "
            f"Saldo: S/ {_money(saldo)} | "
            f"Banco: {_safe_str(ar.banco) or '-'}"
        )

    title = "documentos próximos a vencer" if notif_type == "SOON" else "documentos vencidos"
    banks_only, banks_with_count = _build_banks_summary(docs_sorted)

    lines = [
        f"Hola {client_name},",
        "",
        f"Te compartimos el detalle consolidado de tus {title}.",
        "",
        "RESUMEN",
        f"- Cantidad de documentos: {len(docs_sorted)}",
        f"- Saldo total: S/ {_money(total_saldo)}",
        f"- Bancos involucrados: {banks_only}",
        f"- Distribución por banco: {banks_with_count}",
        "",
        "DETALLE",
        *rows,
        "",
        "Por favor regularizar en caso corresponda.",
        "",
        "Gracias,",
        company,
    ]

    return "\n".join(lines)


def _build_group_body_html(
    tpl: EmailTemplate,
    notif_type: str,
    client_name: str,
    docs: List[AccountReceivable],
) -> str:
    company = _safe_str(getattr(tpl, "companyName", None)) or "Mi Empresa"

    total_saldo = Decimal("0.00")
    rows_html = ""

    docs_sorted = sorted(
        docs,
        key=lambda x: (
            x.vencimiento or date.max,
            x.id or 0,
        )
    )

    for ar in docs_sorted:
        saldo = ar.saldo if ar.saldo is not None else ar.importe or Decimal("0.00")
        saldo = Decimal(str(saldo or 0))
        importe = ar.importe or Decimal("0.00")
        total_saldo += saldo

        rows_html += f"""
        <tr>
            <td style="padding:8px;border:1px solid #ddd;">{_doc_label(ar)}</td>
            <td style="padding:8px;border:1px solid #ddd;">{_safe_str(ar.nro_unico) or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{ar.vencimiento or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{_tipo_doc(ar)}</td>
            <td style="padding:8px;border:1px solid #ddd;">{_safe_str(ar.banco) or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">{_money(Decimal(str(importe or 0)))}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">{_money(saldo)}</td>
        </tr>
        """

    title = "documentos próximos a vencer" if notif_type == "SOON" else "documentos vencidos"
    banks_only, banks_with_count = _build_banks_summary(docs_sorted)

    return f"""
    <div style="font-family:Arial,sans-serif;color:#222;">
      <h2>Aviso de cobranza</h2>
      <p>Hola <b>{client_name}</b>,</p>
      <p>Te compartimos el detalle consolidado de tus <b>{title}</b>.</p>

      <h3>Resumen</h3>
      <ul>
        <li>Cantidad de documentos: <b>{len(docs_sorted)}</b></li>
        <li>Saldo total: <b>S/ {_money(total_saldo)}</b></li>
        <li>Bancos involucrados: <b>{banks_only}</b></li>
        <li>Distribución por banco: <b>{banks_with_count}</b></li>
      </ul>

      <h3>Detalle</h3>
      <table style="border-collapse:collapse;width:100%;font-size:13px;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="padding:8px;border:1px solid #ddd;">Letra/Factura</th>
            <th style="padding:8px;border:1px solid #ddd;">N° Único</th>
            <th style="padding:8px;border:1px solid #ddd;">Vencimiento</th>
            <th style="padding:8px;border:1px solid #ddd;">Tipo</th>
            <th style="padding:8px;border:1px solid #ddd;">Banco</th>
            <th style="padding:8px;border:1px solid #ddd;">Importe</th>
            <th style="padding:8px;border:1px solid #ddd;">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {rows_html}
        </tbody>
      </table>

      <p style="margin-top:16px;">Por favor regularizar en caso corresponda.</p>
      <p style="margin-top:16px;">Gracias,<br>{company}</p>
    </div>
    """


def run_reminders_once(db: Session) -> Dict[str, int]:
    """
    Ejecuta 1 ciclo:
    - busca AR
    - decide envíos
    - AGRUPA por cliente + tipo
    - manda 1 correo consolidado por cliente/tipo
    - loguea cada documento enviado
    """
    logger.info("============================================================")
    logger.info("[run] INICIO run_reminders_once")
    logger.info("============================================================")

    tpl = get_or_create_template(db)

    logger.info(
        "[template] id=%s enabled=%s sendHour=%s sendMinute=%s soonDays=%s sendOverdue=%s overdueRepeatDays=%s soonRepeatDays=%s companyName=%s",
        getattr(tpl, "id", None),
        getattr(tpl, "enabled", None),
        getattr(tpl, "sendHour", None),
        getattr(tpl, "sendMinute", None),
        getattr(tpl, "soonDays", None),
        getattr(tpl, "sendOverdue", None),
        getattr(tpl, "overdueRepeatDays", None),
        getattr(tpl, "soonRepeatDays", None),
        getattr(tpl, "companyName", None),
    )

    if not tpl.enabled:
        logger.warning("[run] template.enabled=False => no se enviará nada")
        return {"checked": 0, "sent": 0, "skipped": 0, "errors": 0, "groups": 0}

    today = date.today()
    logger.info("[run] fecha_hoy=%s", today)

    q = (
        db.query(AccountReceivable)
        .filter(AccountReceivable.vencimiento.isnot(None))
        .order_by(AccountReceivable.vencimiento.asc(), AccountReceivable.id.asc())
    )
    items = q.all()

    logger.info("[run] total_account_receivables_con_vencimiento=%s", len(items))

    checked = 0
    sent = 0
    skipped = 0
    errors = 0
    groups_sent = 0

    cc_emails = parse_email_list(getattr(tpl, "ccEmails", None))
    bcc_emails = parse_email_list(getattr(tpl, "bccEmails", None))

    logger.info("[run] cc_emails=%s", cc_emails)
    logger.info("[run] bcc_emails=%s", bcc_emails)

    grouped: Dict[Tuple[int, str], Dict[str, Any]] = {}

    for ar in items:
        checked += 1

        logger.info(
            "[eval] ar_id=%s client_id=%s doc=%s estado=%s vencimiento=%s importe=%s saldo=%s",
            ar.id,
            ar.client_id,
            _doc_label(ar),
            ar.estado,
            ar.vencimiento,
            ar.importe,
            ar.saldo,
        )

        cls = classify(ar, tpl, today)
        if not cls:
            skipped += 1
            logger.info("[skip] ar_id=%s motivo=no_classify", ar.id)
            continue

        notif_type, diff = cls
        repeat_days = int(tpl.soonRepeatDays if notif_type == "SOON" else tpl.overdueRepeatDays)

        logger.info(
            "[eval.ok] ar_id=%s notif_type=%s diff=%s repeat_days=%s",
            ar.id,
            notif_type,
            diff,
            repeat_days,
        )

        if not _should_send(db, ar.id, notif_type, repeat_days):
            skipped += 1
            logger.info(
                "[skip] ar_id=%s motivo=cooldown notif_type=%s repeat_days=%s",
                ar.id,
                notif_type,
                repeat_days,
            )
            continue

        client = None
        if ar.client_id:
            client = db.query(Client).filter(Client.id == ar.client_id).first()

        if not client:
            skipped += 1
            logger.warning(
                "[skip] ar_id=%s motivo=sin_cliente client_id=%s",
                ar.id,
                ar.client_id,
            )
            continue

        logger.info(
            "[client] ar_id=%s client_id=%s razon_social=%s primary_email=%s email_raw=%s",
            ar.id,
            getattr(client, "id", None),
            getattr(client, "razon_social", None),
            getattr(client, "primary_email", None),
            getattr(client, "email_raw", None),
        )

        to_emails = _get_client_emails(client)
        if not to_emails:
            skipped += 1
            logger.warning(
                "[skip] ar_id=%s motivo=sin_email client_id=%s razon_social=%s",
                ar.id,
                getattr(client, "id", None),
                getattr(client, "razon_social", None),
            )
            continue

        key = (client.id, notif_type)
        if key not in grouped:
            grouped[key] = {
                "client": client,
                "notif_type": notif_type,
                "to_emails": to_emails,
                "docs": [],
            }
            logger.info(
                "[group.new] client_id=%s notif_type=%s to=%s",
                client.id,
                notif_type,
                to_emails,
            )

        grouped[key]["docs"].append(ar)

        logger.info(
            "[group.add] client_id=%s notif_type=%s ar_id=%s doc=%s",
            client.id,
            notif_type,
            ar.id,
            _doc_label(ar),
        )

    logger.info("[group] total_grupos_armados=%s", len(grouped))

    for (_client_id, notif_type), pack in grouped.items():
        client: Client = pack["client"]
        docs: List[AccountReceivable] = pack["docs"]
        to_emails: List[str] = pack["to_emails"]

        if not docs:
            logger.warning(
                "[group.skip] client_id=%s notif_type=%s motivo=sin_docs",
                _client_id,
                notif_type,
            )
            continue

        client_name = _safe_str(client.razon_social) or "Cliente"

        total_saldo = Decimal("0.00")
        for ar in docs:
            saldo = ar.saldo if ar.saldo is not None else ar.importe or Decimal("0.00")
            total_saldo += Decimal(str(saldo or 0))

        banks_only, banks_with_count = _build_banks_summary(docs)

        logger.info(
            "[group.ready] client_id=%s client_name=%s notif_type=%s docs_count=%s total_saldo=%s bancos=%s to=%s",
            _client_id,
            client_name,
            notif_type,
            len(docs),
            total_saldo,
            banks_with_count,
            to_emails,
        )

        subject = _build_group_subject(
            tpl=tpl,
            notif_type=notif_type,
            client_name=client_name,
            docs_count=len(docs),
            total_saldo=total_saldo,
            banks_only=banks_only,
        )
        body_text = _build_group_body_text(
            tpl=tpl,
            notif_type=notif_type,
            client_name=client_name,
            docs=docs,
        )
        body_html = _build_group_body_html(
            tpl=tpl,
            notif_type=notif_type,
            client_name=client_name,
            docs=docs,
        )

        logger.info(
            "[send.try] client_id=%s notif_type=%s subject=%s docs_count=%s",
            _client_id,
            notif_type,
            subject,
            len(docs),
        )

        for ar in docs:
            logger.info(
                "[send.doc] client_id=%s notif_type=%s ar_id=%s doc=%s vencimiento=%s saldo=%s banco=%s",
                _client_id,
                notif_type,
                ar.id,
                _doc_label(ar),
                ar.vencimiento,
                ar.saldo if ar.saldo is not None else ar.importe,
                _safe_str(ar.banco) or "-",
            )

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

            logger.info(
                "[send.ok] client_id=%s notif_type=%s to=%s cc=%s bcc=%s docs_count=%s",
                _client_id,
                notif_type,
                to_emails,
                cc_emails,
                bcc_emails,
                len(docs),
            )

            for ar in docs:
                log = EmailNotificationLog(
                    userId=USER_ID,
                    accountReceivableId=ar.id,
                    notifType=notif_type,
                    toEmails={"to": to_emails, "cc": cc_emails, "bcc": bcc_emails},
                    subject=subject[:255],
                )
                db.add(log)

                logger.info(
                    "[log.add] ar_id=%s notif_type=%s subject=%s",
                    ar.id,
                    notif_type,
                    subject[:255],
                )

            db.commit()

            logger.info(
                "[commit.ok] client_id=%s notif_type=%s docs_count=%s",
                _client_id,
                notif_type,
                len(docs),
            )

            sent += len(docs)
            groups_sent += 1

        except Exception as e:
            db.rollback()
            errors += 1
            logger.exception(
                "[send.error] client_id=%s notif_type=%s docs_count=%s err=%s",
                _client_id,
                notif_type,
                len(docs),
                str(e),
            )

    logger.info("------------------------------------------------------------")
    logger.info(
        "[run.resumen] checked=%s sent=%s skipped=%s errors=%s groups=%s",
        checked,
        sent,
        skipped,
        errors,
        groups_sent,
    )
    logger.info("[run] FIN run_reminders_once")
    logger.info("============================================================")

    return {
        "checked": checked,
        "sent": sent,
        "skipped": skipped,
        "errors": errors,
        "groups": groups_sent,
    }