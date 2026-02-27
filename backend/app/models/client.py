# app/models/client.py
from __future__ import annotations

from datetime import datetime, date
from typing import Optional, List

from sqlalchemy import String, Integer, Date, DateTime, Text, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from sqlalchemy.dialects.postgresql import JSONB

from app.db.base import Base


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    # Identidad / Llaves
    code: Mapped[Optional[str]] = mapped_column(String(32), index=True)  # "Código"
    razon_social: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    razon_social_norm: Mapped[str] = mapped_column(String(255), nullable=False, index=True)

    tipo_documento: Mapped[Optional[str]] = mapped_column(String(64))
    ruc: Mapped[Optional[str]] = mapped_column(String(32), index=True)
    dni: Mapped[Optional[str]] = mapped_column(String(32), index=True)

    # Contacto
    direccion: Mapped[Optional[str]] = mapped_column(Text)
    telefono: Mapped[Optional[str]] = mapped_column(String(64))
    fax: Mapped[Optional[str]] = mapped_column(String(64))

    email_raw: Mapped[Optional[str]] = mapped_column(Text)  # tal cual del Excel
    emails: Mapped[Optional[dict]] = mapped_column(JSONB)   # {"primary": "...", "all": ["..",".."]}

    web: Mapped[Optional[str]] = mapped_column(String(255))

    # Comercial / Config
    cta_cte: Mapped[Optional[str]] = mapped_column(String(32))
    banco: Mapped[Optional[str]] = mapped_column(String(64))
    banco_desc: Mapped[Optional[str]] = mapped_column(String(255))

    forma_pago: Mapped[Optional[str]] = mapped_column(String(64))
    forma_pago_desc: Mapped[Optional[str]] = mapped_column(String(255))

    vendedor: Mapped[Optional[str]] = mapped_column(String(64))
    vendedor_desc: Mapped[Optional[str]] = mapped_column(String(255))

    giro_negocio: Mapped[Optional[str]] = mapped_column(String(64))
    giro_negocio_desc: Mapped[Optional[str]] = mapped_column(String(255))

    tipo_precio: Mapped[Optional[str]] = mapped_column(String(64))
    tipo_precio_desc: Mapped[Optional[str]] = mapped_column(String(255))

    descuento: Mapped[Optional[str]] = mapped_column(String(32))

    moneda_credito: Mapped[Optional[str]] = mapped_column(String(16))
    moneda_nacional: Mapped[Optional[str]] = mapped_column(String(16))
    moneda_extranjera: Mapped[Optional[str]] = mapped_column(String(16))

    representante: Mapped[Optional[str]] = mapped_column(String(255))

    transportista: Mapped[Optional[str]] = mapped_column(String(64))
    transportista_desc: Mapped[Optional[str]] = mapped_column(String(255))

    zona: Mapped[Optional[str]] = mapped_column(String(64))
    zona_desc: Mapped[Optional[str]] = mapped_column(String(255))

    auto_digemid: Mapped[Optional[str]] = mapped_column(String(64))

    estado: Mapped[Optional[str]] = mapped_column(String(32))
    fecha_estado: Mapped[Optional[date]] = mapped_column(Date)
    fecha_registro: Mapped[Optional[date]] = mapped_column(Date)

    distrito: Mapped[Optional[str]] = mapped_column(String(128))
    provincia: Mapped[Optional[str]] = mapped_column(String(128))
    departamento: Mapped[Optional[str]] = mapped_column(String(128))

    fecha_ultima_venta: Mapped[Optional[date]] = mapped_column(Date)

    # Auditoría
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relación: Cliente -> Cuentas por cobrar
    receivables: Mapped[List["AccountReceivable"]] = relationship(
        "AccountReceivable",
        back_populates="client",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    @property
    def primary_email(self) -> Optional[str]:
        """
        Devuelve el primer correo guardado en emails["primary"].
        Fallback: si emails no existe, intenta sacar el primero de email_raw.
        """
        if isinstance(self.emails, dict):
            p = (self.emails.get("primary") or "").strip()
            if p:
                return p

        # fallback por si hay data vieja
        raw = (self.email_raw or "").strip()
        if not raw:
            return None
        first = raw.split(",")[0].strip()
        return first or None


Index("ix_clients_ruc_dni_code", Client.ruc, Client.dni, Client.code)
Index("ix_clients_razon_norm", Client.razon_social_norm)