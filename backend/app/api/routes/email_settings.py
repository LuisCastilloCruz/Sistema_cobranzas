#backend/app/api/routes/email_Settings.py
import logging
import smtplib
import poplib
import ssl
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError, IntegrityError

from app.db.session import get_db
from app.schemas.email_settings import EmailSettings
from app.models.email_settings import EmailSettings as EmailSettingsModel
from app.core.crypto_vault import encrypt_secret, decrypt_secret

logger = logging.getLogger("email_settings")

router = APIRouter(prefix="/email-settings", tags=["email-settings"])

# TEMP: tu sistema tiene 1 user. Luego lo sacas del JWT.
USER_ID = 1


def _safe_bool(v: bool) -> str:
    return "1" if v else "0"


class TestSmtpRequest(BaseModel):
    testTo: EmailStr


class TestResult(BaseModel):
    ok: bool
    message: str


@router.get("", response_model=EmailSettings)
def get_email_settings(request: Request, db: Session = Depends(get_db)):
    rid = request.headers.get("x-request-id", "-")
    logger.info(f"[rid={rid}] GET /email-settings userId={USER_ID}")

    try:
        row = db.query(EmailSettingsModel).filter(EmailSettingsModel.userId == USER_ID).first()

        if not row:
            logger.warning(f"[rid={rid}] no row found -> creating defaults userId={USER_ID}")
            row = EmailSettingsModel(userId=USER_ID)
            db.add(row)
            db.commit()
            db.refresh(row)
            logger.info(f"[rid={rid}] created email_settings id={row.id} userId={row.userId}")

        return to_response(row)

    except IntegrityError as e:
        db.rollback()
        logger.exception(f"[rid={rid}] IntegrityError GET /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"DB IntegrityError: {str(e.orig) if e.orig else str(e)}")

    except SQLAlchemyError as e:
        db.rollback()
        logger.exception(f"[rid={rid}] SQLAlchemyError GET /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"DB Error: {str(e)}")

    except Exception as e:
        db.rollback()
        logger.exception(f"[rid={rid}] Unhandled error GET /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"Unhandled error: {str(e)}")


@router.put("", response_model=EmailSettings)
def save_email_settings(payload: EmailSettings, request: Request, db: Session = Depends(get_db)):
    rid = request.headers.get("x-request-id", "-")

    # 🚫 NO loguear passwords
    logger.info(
        f"[rid={rid}] PUT /email-settings userId={USER_ID} "
        f"pop3.enabled={_safe_bool(payload.pop3.enabled)} smtp.enabled={_safe_bool(payload.smtp.enabled)} "
        f"pop3.host={payload.pop3.host!r} pop3.port={payload.pop3.port} "
        f"smtp.host={payload.smtp.host!r} smtp.port={payload.smtp.port} "
        f"smtp.fromEmail={payload.smtp.fromEmail!r}"
    )

    try:
        row = db.query(EmailSettingsModel).filter(EmailSettingsModel.userId == USER_ID).first()

        if not row:
            logger.warning(f"[rid={rid}] no row found -> creating row userId={USER_ID}")
            row = EmailSettingsModel(userId=USER_ID)
            db.add(row)
            db.flush()

        # POP3
        row.pop3Enabled = payload.pop3.enabled
        row.pop3Host = payload.pop3.host
        row.pop3Port = payload.pop3.port
        row.pop3Username = payload.pop3.username
        row.pop3Security = payload.pop3.security
        row.pop3AuthMethod = payload.pop3.authMethod
        row.pop3TimeoutSeconds = payload.pop3.timeoutSeconds
        row.pop3Notes = payload.pop3.notes

        if payload.pop3.password is not None and payload.pop3.password.strip():
            enc = encrypt_secret(payload.pop3.password)
            row.pop3PasswordEnc = enc["enc"]
            row.pop3PasswordIv = enc["iv"]
            row.pop3PasswordTag = enc.get("tag", "")
            logger.info(f"[rid={rid}] pop3 password updated (encrypted)")

        # SMTP
        row.smtpEnabled = payload.smtp.enabled
        row.smtpHost = payload.smtp.host
        row.smtpPort = payload.smtp.port
        row.smtpUsername = payload.smtp.username
        row.smtpSecurity = payload.smtp.security
        row.smtpTimeoutSeconds = payload.smtp.timeoutSeconds

        row.smtpFromName = payload.smtp.fromName
        row.smtpFromEmail = payload.smtp.fromEmail
        row.smtpReplyTo = payload.smtp.replyTo
        row.smtpNotes = payload.smtp.notes

        if payload.smtp.password is not None and payload.smtp.password.strip():
            enc = encrypt_secret(payload.smtp.password)
            row.smtpPasswordEnc = enc["enc"]
            row.smtpPasswordIv = enc["iv"]
            row.smtpPasswordTag = enc.get("tag", "")
            logger.info(f"[rid={rid}] smtp password updated (encrypted)")

        db.commit()
        db.refresh(row)
        logger.info(f"[rid={rid}] saved email_settings id={row.id} userId={row.userId}")

        return to_response(row)

    except IntegrityError as e:
        db.rollback()
        logger.exception(f"[rid={rid}] IntegrityError PUT /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"DB IntegrityError: {str(e.orig) if e.orig else str(e)}")

    except SQLAlchemyError as e:
        db.rollback()
        logger.exception(f"[rid={rid}] SQLAlchemyError PUT /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"DB Error: {str(e)}")

    except Exception as e:
        db.rollback()
        logger.exception(f"[rid={rid}] Unhandled error PUT /email-settings userId={USER_ID}")
        raise HTTPException(status_code=500, detail=f"Unhandled error: {str(e)}")


@router.post("/test-smtp", response_model=TestResult)
def test_smtp(payload: TestSmtpRequest, request: Request, db: Session = Depends(get_db)):
    rid = request.headers.get("x-request-id", "-")
    logger.info(f"[rid={rid}] POST /email-settings/test-smtp userId={USER_ID} to={payload.testTo}")

    row = db.query(EmailSettingsModel).filter(EmailSettingsModel.userId == USER_ID).first()
    if not row or not row.smtpEnabled:
        raise HTTPException(status_code=400, detail="SMTP no está habilitado.")

    if not row.smtpHost or not row.smtpPort or not row.smtpUsername:
        raise HTTPException(status_code=400, detail="SMTP incompleto: host/port/username requerido.")

    if not row.smtpPasswordEnc or not row.smtpPasswordIv:
        raise HTTPException(status_code=400, detail="No hay password SMTP guardado. Guarda configuración primero.")

    smtp_pass = decrypt_secret(row.smtpPasswordEnc, row.smtpPasswordIv)

    from_email = (row.smtpFromEmail or row.smtpUsername or "").strip()
    if not from_email:
        raise HTTPException(status_code=400, detail="From Email vacío. Configura smtp.fromEmail.")

    from_name = (row.smtpFromName or "Sistema").strip()
    reply_to = (row.smtpReplyTo or "").strip() or None

    security_mode = (row.smtpSecurity or "STARTTLS").upper().strip()
    timeout = int(row.smtpTimeoutSeconds or 20)

    msg = EmailMessage()
    msg["Subject"] = "✅ Prueba SMTP"
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = payload.testTo
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content("Si estás leyendo esto, el envío SMTP desde el sistema funciona ✅")

    try:
        if security_mode == "SSL_TLS":
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(row.smtpHost, row.smtpPort, timeout=timeout, context=context) as s:
                s.login(row.smtpUsername, smtp_pass)
                s.send_message(msg)

        else:
            with smtplib.SMTP(row.smtpHost, row.smtpPort, timeout=timeout) as s:
                s.ehlo()
                if security_mode == "STARTTLS":
                    s.starttls(context=ssl.create_default_context())
                    s.ehlo()
                s.login(row.smtpUsername, smtp_pass)
                s.send_message(msg)

        return TestResult(ok=True, message=f"SMTP OK. Enviado a {payload.testTo}")

    except Exception as e:
        logger.exception(f"[rid={rid}] SMTP test failed")
        raise HTTPException(status_code=400, detail=f"Falló prueba SMTP: {str(e)}")


@router.post("/test-pop3", response_model=TestResult)
def test_pop3(request: Request, db: Session = Depends(get_db)):
    rid = request.headers.get("x-request-id", "-")
    logger.info(f"[rid={rid}] POST /email-settings/test-pop3 userId={USER_ID}")

    row = db.query(EmailSettingsModel).filter(EmailSettingsModel.userId == USER_ID).first()
    if not row or not row.pop3Enabled:
        raise HTTPException(status_code=400, detail="POP3 no está habilitado.")

    if not row.pop3Host or not row.pop3Port or not row.pop3Username:
        raise HTTPException(status_code=400, detail="POP3 incompleto: host/port/username requerido.")

    if not row.pop3PasswordEnc or not row.pop3PasswordIv:
        raise HTTPException(status_code=400, detail="No hay password POP3 guardado. Guarda configuración primero.")

    pop_pass = decrypt_secret(row.pop3PasswordEnc, row.pop3PasswordIv)
    security_mode = (row.pop3Security or "SSL_TLS").upper().strip()
    timeout = int(row.pop3TimeoutSeconds or 20)

    try:
        if security_mode == "SSL_TLS":
            ctx = ssl.create_default_context()
            p = poplib.POP3_SSL(row.pop3Host, row.pop3Port, timeout=timeout, context=ctx)
        else:
            p = poplib.POP3(row.pop3Host, row.pop3Port, timeout=timeout)

        p.user(row.pop3Username)
        p.pass_(pop_pass)
        # stat() devuelve (#msgs, size). Con esto ya sabes que login ok.
        stat = p.stat()
        p.quit()

        return TestResult(ok=True, message=f"POP3 OK. Mensajes={stat[0]} TamañoTotal={stat[1]}")

    except Exception as e:
        logger.exception(f"[rid={rid}] POP3 test failed")
        raise HTTPException(status_code=400, detail=f"Falló prueba POP3: {str(e)}")



def to_response(row: EmailSettingsModel) -> EmailSettings:
    # ✅ password "set" si hay enc + iv (en tu modelo default es "")
    pop3_set = bool((row.pop3PasswordEnc or "").strip() and (row.pop3PasswordIv or "").strip())
    smtp_set = bool((row.smtpPasswordEnc or "").strip() and (row.smtpPasswordIv or "").strip())

    return EmailSettings(
        pop3={
            "enabled": row.pop3Enabled,
            "host": row.pop3Host,
            "port": row.pop3Port,
            "username": row.pop3Username,
            "password": None,  # 👈 nunca devolver
            "security": row.pop3Security,
            "authMethod": row.pop3AuthMethod,
            "timeoutSeconds": row.pop3TimeoutSeconds,
            "notes": row.pop3Notes,
            "passwordSet": pop3_set,  # ✅ CLAVE
        },
        smtp={
            "enabled": row.smtpEnabled,
            "host": row.smtpHost,
            "port": row.smtpPort,
            "username": row.smtpUsername,
            "password": None,  # 👈 nunca devolver
            "security": row.smtpSecurity,
            "timeoutSeconds": row.smtpTimeoutSeconds,
            "fromName": row.smtpFromName,
            "fromEmail": row.smtpFromEmail,
            "replyTo": row.smtpReplyTo,
            "testTo": "",  # ui-only
            "notes": row.smtpNotes,
            "passwordSet": smtp_set,  # ✅ CLAVE
        },
    )