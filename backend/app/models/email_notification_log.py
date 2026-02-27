#backend/app/models/email_notification_log.py

from datetime import datetime
from typing import Optional

from sqlalchemy import Integer, DateTime, String, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func
from sqlalchemy.dialects.postgresql import JSONB

from app.db.base import Base


class EmailNotificationLog(Base):
    """
    Log para evitar duplicados y controlar cooldown.
    notifType: "SOON" | "OVERDUE"
    """
    __tablename__ = "email_notification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    userId: Mapped[int] = mapped_column(Integer, index=True, default=1)

    accountReceivableId: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("account_receivables.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    notifType: Mapped[str] = mapped_column(String(16), index=True)  # SOON / OVERDUE

    toEmails: Mapped[Optional[dict]] = mapped_column(JSONB)  # {"to":[...]}
    subject: Mapped[Optional[str]] = mapped_column(String(255))

    sentAt: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)

Index("ix_email_notif_lookup", EmailNotificationLog.userId, EmailNotificationLog.accountReceivableId, EmailNotificationLog.notifType, EmailNotificationLog.sentAt)