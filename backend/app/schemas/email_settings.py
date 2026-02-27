# app/schemas/email_settings.py
from pydantic import BaseModel, Field
from typing import Literal, Optional

SecurityMode = Literal["NONE", "SSL_TLS", "STARTTLS"]
AuthMethod = Literal["AUTO", "PLAIN", "LOGIN"]

class Pop3Settings(BaseModel):
    enabled: bool = False
    host: str = ""
    port: int = Field(default=995, ge=1, le=65535)
    username: str = ""

    # 👇 opcional: si no lo mandas, NO se cambia en backend
    password: Optional[str] = None

    security: SecurityMode = "SSL_TLS"
    authMethod: AuthMethod = "AUTO"
    timeoutSeconds: int = Field(default=20, ge=1, le=120)
    notes: str = ""

    # ✅ backend lo devuelve para que el front NO lo pida otra vez
    passwordSet: bool = False


class SmtpSettings(BaseModel):
    enabled: bool = True
    host: str = ""
    port: int = Field(default=587, ge=1, le=65535)
    username: str = ""

    # 👇 opcional: si no lo mandas, NO se cambia en backend
    password: Optional[str] = None

    security: SecurityMode = "STARTTLS"
    timeoutSeconds: int = Field(default=20, ge=1, le=120)

    fromName: str = ""
    fromEmail: str = ""
    replyTo: str = ""

    testTo: str = ""  # ui-only
    notes: str = ""

    # ✅ backend lo devuelve para que el front NO lo pida otra vez
    passwordSet: bool = False


class EmailSettings(BaseModel):
    pop3: Pop3Settings
    smtp: SmtpSettings