import ssl
import smtplib
from email.message import EmailMessage
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.email_settings import EmailSettings as EmailSettingsModel
from app.core.crypto_vault import decrypt_secret


USER_ID = 1  # como en tu email_Settings.py


def _dedup_keep_order(items: Optional[List[str]]) -> List[str]:
    if not items:
        return []
    out: List[str] = []
    seen = set()
    for x in items:
        e = (x or "").strip()
        if not e:
            continue
        k = e.lower()
        if k in seen:
            continue
        seen.add(k)
        out.append(e)
    return out


def load_smtp_settings(db: Session) -> Tuple[str, int, str, str, str, Optional[str], str, int, str]:
    """
    return:
      host, port, username, password, from_name, reply_to, from_email, timeout, security_mode
    """
    row = db.query(EmailSettingsModel).filter(EmailSettingsModel.userId == USER_ID).first()
    if not row or not row.smtpEnabled:
        raise ValueError("SMTP no está habilitado.")

    if not row.smtpHost or not row.smtpPort or not row.smtpUsername:
        raise ValueError("SMTP incompleto: host/port/username requerido.")

    if not row.smtpPasswordEnc or not row.smtpPasswordIv:
        raise ValueError("No hay password SMTP guardado.")

    smtp_pass = decrypt_secret(row.smtpPasswordEnc, row.smtpPasswordIv)

    from_email = (row.smtpFromEmail or row.smtpUsername or "").strip()
    if not from_email:
        raise ValueError("From Email vacío. Configura smtp.fromEmail.")

    from_name = (row.smtpFromName or "Sistema").strip()
    reply_to = (row.smtpReplyTo or "").strip() or None
    security_mode = (row.smtpSecurity or "STARTTLS").upper().strip()
    timeout = int(row.smtpTimeoutSeconds or 20)

    return (
        row.smtpHost,
        int(row.smtpPort),
        row.smtpUsername,
        smtp_pass,
        from_name,
        reply_to,
        from_email,
        timeout,
        security_mode,
    )


def send_email_smtp(
    db: Session,
    *,
    to_emails: List[str],
    subject: str,
    body_text: str,
    body_html: Optional[str] = None,
    cc_emails: Optional[List[str]] = None,
    bcc_emails: Optional[List[str]] = None,
) -> None:
    """
    Envía email vía SMTP con CC/BCC opcional.
    - CC se pone en header "Cc"
    - BCC NO se pone en header
    - Para que BCC reciba, se usa to_addrs= (to + cc + bcc)
    """
    host, port, username, password, from_name, reply_to, from_email, timeout, security_mode = load_smtp_settings(db)

    to_emails = _dedup_keep_order(to_emails)
    cc_emails = _dedup_keep_order(cc_emails)
    bcc_emails = _dedup_keep_order(bcc_emails)

    # destinatarios reales (incluye bcc)
    all_rcpt = _dedup_keep_order([*to_emails, *cc_emails, *bcc_emails])
    if not all_rcpt:
        return

    msg = EmailMessage()
    msg["Subject"] = subject or ""
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = ", ".join(to_emails) if to_emails else ""
    if cc_emails:
        msg["Cc"] = ", ".join(cc_emails)
    if reply_to:
        msg["Reply-To"] = reply_to

    msg.set_content(body_text or "")

    if body_html and body_html.strip():
        msg.add_alternative(body_html, subtype="html")

    if security_mode == "SSL_TLS":
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(host, port, timeout=timeout, context=context) as s:
            s.login(username, password)
            s.send_message(msg, to_addrs=all_rcpt)
    else:
        with smtplib.SMTP(host, port, timeout=timeout) as s:
            s.ehlo()
            if security_mode == "STARTTLS":
                s.starttls(context=ssl.create_default_context())
                s.ehlo()
            s.login(username, password)
            s.send_message(msg, to_addrs=all_rcpt)