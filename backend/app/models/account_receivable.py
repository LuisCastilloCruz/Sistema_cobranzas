# backend/app/models/account_receivable.py
from __future__ import annotations

from datetime import datetime, date
from decimal import Decimal
from typing import Optional

from sqlalchemy import Integer, String, Date, DateTime, Text, ForeignKey, Numeric, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base


class AccountReceivable(Base):
    """
    Tabla: account_receivables
    """
    __tablename__ = "account_receivables"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    client_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("clients.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    condicion: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    banco: Mapped[Optional[str]] = mapped_column(String(64), index=True)

    nro_unico: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    nro_letra_factura: Mapped[Optional[str]] = mapped_column(String(64), index=True)

    nombre_aceptante: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    nombre_aceptante_norm: Mapped[str] = mapped_column(String(255), nullable=False, index=True)

    fecha_emision: Mapped[Optional[date]] = mapped_column(Date, index=True)
    vencimiento: Mapped[Optional[date]] = mapped_column(Date, index=True)

    moneda: Mapped[Optional[str]] = mapped_column(String(32), index=True)

    importe: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 2))
    saldo: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 2))

    estado: Mapped[Optional[str]] = mapped_column(String(64), index=True)

    observaciones: Mapped[Optional[str]] = mapped_column(Text)
    vendedor_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("vendedores.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    vendedor = relationship("Vendedor")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    client = relationship("Client", back_populates="receivables")


Index("ix_ar_vencimiento_estado", AccountReceivable.vencimiento, AccountReceivable.estado)
Index("ix_ar_banco_vendedor", AccountReceivable.banco, AccountReceivable.vendedor_id)
Index("ix_ar_doc_keys", AccountReceivable.nro_unico, AccountReceivable.nro_letra_factura)
Index("ix_ar_aceptante_norm", AccountReceivable.nombre_aceptante_norm)