from datetime import datetime
from typing import Optional

from sqlalchemy import Integer, String, Boolean, DateTime, Text, Index
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class EmailTemplate(Base):
    """
    Plantilla y reglas para recordatorios.
    """
    __tablename__ = "email_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    userId: Mapped[int] = mapped_column(Integer, index=True, default=1)

    enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    # ✅ horario diario (hora/minuto)
    sendHour: Mapped[int] = mapped_column(Integer, default=6)     # 0..23
    sendMinute: Mapped[int] = mapped_column(Integer, default=0)   # 0..59

    # Reglas
    soonDays: Mapped[int] = mapped_column(Integer, default=7)
    sendOverdue: Mapped[bool] = mapped_column(Boolean, default=True)
    overdueRepeatDays: Mapped[int] = mapped_column(Integer, default=3)
    soonRepeatDays: Mapped[int] = mapped_column(Integer, default=7)

    # Contenido
    subjectSoon: Mapped[str] = mapped_column(String(255), default="Aviso: documento próximo a vencer")
    subjectOverdue: Mapped[str] = mapped_column(String(255), default="Aviso: documento vencido")

    bodyTextSoon: Mapped[str] = mapped_column(
        Text,
        default=(
            "Hola {{cliente}},\n\n"
            "Te recordamos que el documento {{doc}} vence el {{vencimiento}}.\n"
            "Saldo: {{saldo}} {{moneda}}\n\n"
            "Gracias.\n{{empresa}}\n"
        ),
    )

    bodyTextOverdue: Mapped[str] = mapped_column(
        Text,
        default=(
            "Hola {{cliente}},\n\n"
            "Tu documento {{doc}} venció el {{vencimiento}}.\n"
            "Saldo pendiente: {{saldo}} {{moneda}}\n\n"
            "Por favor regularizar.\n{{empresa}}\n"
        ),
    )

    bodyHtmlSoon: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    bodyHtmlOverdue: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    companyName: Mapped[str] = mapped_column(String(255), default="Mi Empresa")

    # ✅ NUEVO: CC/BCC para recordatorios
    # Se guardan como string: "a@x.com, b@y.com"
    ccEmails: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    bccEmails: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


Index("ix_email_templates_user", EmailTemplate.userId)