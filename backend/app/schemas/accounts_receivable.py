# backend/app/schemas/accounts_receivable.py
from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel


class AccountReceivableBase(BaseModel):
    condicion: Optional[str] = None
    banco: Optional[str] = None
    nro_unico: Optional[str] = None
    nro_letra_factura: Optional[str] = None

    nombre_aceptante: str
    vencimiento: Optional[date] = None
    fecha_emision: Optional[date] = None

    moneda: Optional[str] = None
    importe: Optional[Decimal] = None
    saldo: Optional[Decimal] = None

    estado: Optional[str] = None
    observaciones: Optional[str] = None

    vendedores: Optional[str] = None
    client_id: Optional[int] = None


class AccountReceivableCreate(AccountReceivableBase):
    pass


class AccountReceivableOut(AccountReceivableBase):
    id: int

    class Config:
        from_attributes = True