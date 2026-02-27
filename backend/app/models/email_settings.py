import uuid
from sqlalchemy import Column, Integer, String, Boolean, DateTime, func
from app.db.base import Base

class EmailSettings(Base):
    __tablename__ = "email_settings"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))  # ✅ IMPORTANTÍSIMO
    userId = Column(Integer, unique=True, index=True, nullable=True)

    # POP3
    pop3Enabled = Column(Boolean, nullable=False, default=False)
    pop3Host = Column(String, nullable=False, default="")
    pop3Port = Column(Integer, nullable=False, default=995)
    pop3Username = Column(String, nullable=False, default="")
    pop3PasswordEnc = Column(String, nullable=False, default="")
    pop3PasswordIv = Column(String, nullable=False, default="")
    pop3PasswordTag = Column(String, nullable=False, default="")
    pop3Security = Column(String, nullable=False, default="SSL_TLS")
    pop3AuthMethod = Column(String, nullable=False, default="AUTO")
    pop3TimeoutSeconds = Column(Integer, nullable=False, default=20)
    pop3Notes = Column(String, nullable=False, default="")

    # SMTP
    smtpEnabled = Column(Boolean, nullable=False, default=True)
    smtpHost = Column(String, nullable=False, default="")
    smtpPort = Column(Integer, nullable=False, default=587)
    smtpUsername = Column(String, nullable=False, default="")
    smtpPasswordEnc = Column(String, nullable=False, default="")
    smtpPasswordIv = Column(String, nullable=False, default="")
    smtpPasswordTag = Column(String, nullable=False, default="")
    smtpSecurity = Column(String, nullable=False, default="STARTTLS")
    smtpTimeoutSeconds = Column(Integer, nullable=False, default=20)

    smtpFromName = Column(String, nullable=False, default="")
    smtpFromEmail = Column(String, nullable=False, default="")
    smtpReplyTo = Column(String, nullable=False, default="")
    smtpNotes = Column(String, nullable=False, default="")

    createdAt = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updatedAt = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)