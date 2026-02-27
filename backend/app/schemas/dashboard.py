from __future__ import annotations
from pydantic import BaseModel
from typing import List, Literal


RangeType = Literal["week", "month"]


class DashboardKpis(BaseModel):
    saldoTotal: float
    vencidasMonto: float
    vencidasCount: int
    porVencerMonto: float
    porVencerCount: int
    vencenHoyMonto: float
    vencenHoyCount: int
    recuperadoMes: float  # por ahora 0.0 si no hay tabla pagos


class DashboardAlert(BaseModel):
    severity: Literal["error", "warning", "info"]
    text: str


class CashflowPoint(BaseModel):
    d: str
    monto: float
    vencido: float


class PieItem(BaseModel):
    name: str
    value: float


class VendedorItem(BaseModel):
    vendedor: str
    total: float
    vencido: float


class TopItem(BaseModel):
    id: int
    cliente: str
    banco: str | None
    venc: str | None
    saldo: float
    vendedor: str | None


class DashboardSummaryResponse(BaseModel):
    range: RangeType
    kpis: DashboardKpis
    alerts: List[DashboardAlert]
    cashflow: List[CashflowPoint]
    estadoPie: List[PieItem]
    vendedores: List[VendedorItem]
    topVencidas: List[TopItem]
    topPorVencer: List[TopItem]