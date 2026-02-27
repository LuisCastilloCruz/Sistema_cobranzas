# app/services/dashboard_service.py
from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from typing import Literal, Optional

from sqlalchemy.orm import Session
from sqlalchemy import func, case, and_, literal

from app.core.logging import get_logger
from app.models.account_receivable import AccountReceivable as AR
from app.models.vendedores import Vendedor
from typing import Literal

BankMetric = Literal["ingresos", "saldo"]
BankScope = Literal["all", "month"]

log = get_logger("service.dashboard")

RangeType = Literal["week", "month"]
MetricType = Literal["saldoTotal", "vencidas", "porVencer", "vencenHoy", "recuperadoMes"]


def _normalize_phone_for_wa(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    digits = "".join(ch for ch in str(raw) if ch.isdigit())
    if not digits:
        return None
    # heurística Perú: si tiene 9 dígitos, asumimos móvil nacional y agregamos 51
    if len(digits) == 9:
        digits = "51" + digits
    return digits

def _to_float(x) -> float:
    if x is None:
        return 0.0
    if isinstance(x, Decimal):
        return float(x)
    return float(x)


def _safe_vendedor_name(v: Optional[Vendedor]) -> Optional[str]:
    if not v:
        return None
    full = " ".join([str(v.nombres or "").strip(), str(v.apellidos or "").strip()]).strip()
    return full or None


def _map_item(ar: AR) -> dict:
    v = getattr(ar, "vendedor", None)
    c = getattr(ar, "client", None)

    # primer correo del cliente
    cliente_email = None
    if c is not None:
        try:
            cliente_email = c.primary_email
        except Exception:
            cliente_email = None

    return {
        "id": ar.id,
        "cliente": ar.nombre_aceptante,
        "banco": ar.banco,
        "venc": ar.vencimiento.isoformat() if ar.vencimiento else None,
        "importe": _to_float(ar.importe),
        "saldo": _to_float(ar.saldo),
        "estado": ar.estado,
        "updated_at": ar.updated_at.isoformat() if ar.updated_at else None,

        "vendedor_id": ar.vendedor_id,
        "vendedor": _safe_vendedor_name(v),
        "vendedor_telefono": _normalize_phone_for_wa(getattr(v, "telefono", None)) if v else None,

        # ✅ nuevo: email del CLIENTE (primer correo)
        "cliente_email": cliente_email,
    }

def get_dashboard_summary(db: Session, range_: RangeType = "week"):
    today = date.today()
    d7 = today + timedelta(days=7)

    base = db.query(AR).filter(AR.saldo.isnot(None), AR.saldo > 0)

    vencidas_filter = and_(AR.vencimiento.isnot(None), AR.vencimiento < today)
    por_vencer_filter = and_(
        AR.vencimiento.isnot(None), AR.vencimiento > today, AR.vencimiento <= d7
    )
    vencen_hoy_filter = and_(AR.vencimiento.isnot(None), AR.vencimiento == today)

    saldo_total = _to_float(
        db.query(func.coalesce(func.sum(AR.saldo), 0)).filter(AR.saldo > 0).scalar()
    )

    vencidas_monto = _to_float(
        db.query(func.coalesce(func.sum(AR.saldo), 0))
        .filter(AR.saldo > 0, vencidas_filter)
        .scalar()
    )
    vencidas_count = base.filter(vencidas_filter).count()

    por_vencer_monto = _to_float(
        db.query(func.coalesce(func.sum(AR.saldo), 0))
        .filter(AR.saldo > 0, por_vencer_filter)
        .scalar()
    )
    por_vencer_count = base.filter(por_vencer_filter).count()

    vencen_hoy_monto = _to_float(
        db.query(func.coalesce(func.sum(AR.saldo), 0))
        .filter(AR.saldo > 0, vencen_hoy_filter)
        .scalar()
    )
    vencen_hoy_count = base.filter(vencen_hoy_filter).count()

    # ✅ Recuperado mes: estado=pagado y updated_at en el mes
    start_month = date(today.year, today.month, 1)

    recuperado_mes = _to_float(
        db.query(func.coalesce(func.sum(AR.importe), 0))
        .filter(
            AR.estado.isnot(None),
            func.lower(AR.estado) == "pagado",
            AR.updated_at.isnot(None),
            func.date(AR.updated_at) >= start_month,
            func.date(AR.updated_at) <= today,
        )
        .scalar()
    )

    vigente_filter = and_(AR.vencimiento.isnot(None), AR.vencimiento > d7)
    vigente_monto = _to_float(
        db.query(func.coalesce(func.sum(AR.saldo), 0))
        .filter(AR.saldo > 0, vigente_filter)
        .scalar()
    )

    estado_pie = [
        {"name": "Vigente", "value": vigente_monto},
        {"name": "Por vencer", "value": por_vencer_monto},
        {"name": "Vencido", "value": vencidas_monto},
    ]

    # =========================
    # Ranking vendedores
    # =========================
    vend_label = func.coalesce(
        func.trim(func.concat(Vendedor.nombres, literal(" "), Vendedor.apellidos)),
        literal("SIN VENDEDOR"),
    ).label("vendedor")

    rank_rows = (
        db.query(
            vend_label,
            func.coalesce(func.sum(AR.saldo), 0).label("total"),
            func.coalesce(
                func.sum(case((AR.vencimiento < today, AR.saldo), else_=0)), 0
            ).label("vencido"),
        )
        .select_from(AR)
        .join(Vendedor, Vendedor.id == AR.vendedor_id, isouter=True)
        .filter(AR.saldo.isnot(None), AR.saldo > 0)
        .group_by(Vendedor.id, vend_label)
        .order_by(
            func.coalesce(
                func.sum(case((AR.vencimiento < today, AR.saldo), else_=0)), 0
            ).desc()
        )
        .limit(10)
        .all()
    )

    vendedores = [
        {
            "vendedor": (r.vendedor or "SIN VENDEDOR"),
            "total": _to_float(r.total),
            "vencido": _to_float(r.vencido),
        }
        for r in rank_rows
    ]

    def map_top(ar: AR):
        return {
            "id": ar.id,
            "cliente": ar.nombre_aceptante,
            "banco": ar.banco,
            "venc": ar.vencimiento.isoformat() if ar.vencimiento else None,
            "saldo": _to_float(ar.saldo),
            "vendedor": _safe_vendedor_name(getattr(ar, "vendedor", None)),
        }

    top_vencidas = (
        db.query(AR)
        .filter(AR.saldo.isnot(None), AR.saldo > 0, vencidas_filter)
        .order_by(AR.saldo.desc())
        .limit(10)
        .all()
    )

    top_por_vencer = (
        db.query(AR)
        .filter(AR.saldo.isnot(None), AR.saldo > 0, por_vencer_filter)
        .order_by(AR.saldo.desc())
        .limit(10)
        .all()
    )

    alerts = [
        {
            "severity": "error",
            "text": f"🔴 {vencidas_count} vencidas por S/ {vencidas_monto:,.2f}",
        },
        {
            "severity": "warning",
            "text": f"🟠 {por_vencer_count} por vencer (7 días) por S/ {por_vencer_monto:,.2f}",
        },
        {
            "severity": "info",
            "text": f"🔵 Hoy vencen {vencen_hoy_count} por S/ {vencen_hoy_monto:,.2f}",
        },
    ]

    cashflow = []
    if range_ == "week":
        start = today - timedelta(days=6)
        days = [start + timedelta(days=i) for i in range(7)]
        for d in days:
            monto = _to_float(
                db.query(func.coalesce(func.sum(AR.saldo), 0))
                .filter(AR.saldo > 0, AR.vencimiento == d)
                .scalar()
            )
            vencido = _to_float(
                db.query(func.coalesce(func.sum(AR.saldo), 0))
                .filter(AR.saldo > 0, AR.vencimiento < d)
                .scalar()
            )
            cashflow.append(
                {"d": d.strftime("%a").capitalize(), "monto": monto, "vencido": vencido}
            )
    else:
        start = today - timedelta(days=27)
        weeks = [
            (start + timedelta(days=i * 7), start + timedelta(days=i * 7 + 6))
            for i in range(4)
        ]
        for i, (a, b) in enumerate(weeks, start=1):
            monto = _to_float(
                db.query(func.coalesce(func.sum(AR.saldo), 0))
                .filter(AR.saldo > 0, AR.vencimiento >= a, AR.vencimiento <= b)
                .scalar()
            )
            vencido = _to_float(
                db.query(func.coalesce(func.sum(AR.saldo), 0))
                .filter(AR.saldo > 0, AR.vencimiento < b)
                .scalar()
            )
            cashflow.append({"d": f"S{i}", "monto": monto, "vencido": vencido})

    resp = {
        "range": range_,
        "kpis": {
            "saldoTotal": saldo_total,
            "vencidasMonto": vencidas_monto,
            "vencidasCount": vencidas_count,
            "porVencerMonto": por_vencer_monto,
            "porVencerCount": por_vencer_count,
            "vencenHoyMonto": vencen_hoy_monto,
            "vencenHoyCount": vencen_hoy_count,
            "recuperadoMes": recuperado_mes,
        },
        "alerts": alerts,
        "cashflow": cashflow,
        "estadoPie": estado_pie,
        "vendedores": vendedores,
        "topVencidas": [map_top(x) for x in top_vencidas],
        "topPorVencer": [map_top(x) for x in top_por_vencer],
    }

    return resp


# ============================================
# ✅ DRILLDOWN para popup (KPI -> lista docs)
# ============================================
def get_dashboard_drilldown(db: Session, metric: MetricType, limit: int = 80):
    today = date.today()
    d7 = today + timedelta(days=7)
    start_month = date(today.year, today.month, 1)

    q = (
        db.query(AR)
        .join(Vendedor, Vendedor.id == AR.vendedor_id, isouter=True)
        .join(AR.client, isouter=True)  # ✅ para que ar.client esté disponible
    )
    if metric == "saldoTotal":
        f = and_(AR.saldo.isnot(None), AR.saldo > 0)
        q = q.filter(f).order_by(AR.saldo.desc())
        total = _to_float(db.query(func.coalesce(func.sum(AR.saldo), 0)).filter(f).scalar())
        count = db.query(func.count(AR.id)).filter(f).scalar() or 0

    elif metric == "vencidas":
        f = and_(AR.saldo.isnot(None), AR.saldo > 0, AR.vencimiento.isnot(None), AR.vencimiento < today)
        q = q.filter(f).order_by(AR.saldo.desc())
        total = _to_float(db.query(func.coalesce(func.sum(AR.saldo), 0)).filter(f).scalar())
        count = db.query(func.count(AR.id)).filter(f).scalar() or 0

    elif metric == "porVencer":
        f = and_(
            AR.saldo.isnot(None), AR.saldo > 0,
            AR.vencimiento.isnot(None), AR.vencimiento > today, AR.vencimiento <= d7
        )
        q = q.filter(f).order_by(AR.saldo.desc())
        total = _to_float(db.query(func.coalesce(func.sum(AR.saldo), 0)).filter(f).scalar())
        count = db.query(func.count(AR.id)).filter(f).scalar() or 0

    elif metric == "vencenHoy":
        f = and_(AR.saldo.isnot(None), AR.saldo > 0, AR.vencimiento.isnot(None), AR.vencimiento == today)
        q = q.filter(f).order_by(AR.saldo.desc())
        total = _to_float(db.query(func.coalesce(func.sum(AR.saldo), 0)).filter(f).scalar())
        count = db.query(func.count(AR.id)).filter(f).scalar() or 0

    elif metric == "recuperadoMes":
        # recuperado = pagado este mes (por updated_at)
        f = and_(
            AR.estado.isnot(None),
            func.lower(AR.estado) == "pagado",
            AR.updated_at.isnot(None),
            func.date(AR.updated_at) >= start_month,
            func.date(AR.updated_at) <= today,
        )
        q = q.filter(f).order_by(AR.updated_at.desc())
        total = _to_float(db.query(func.coalesce(func.sum(AR.importe), 0)).filter(f).scalar())
        count = db.query(func.count(AR.id)).filter(f).scalar() or 0

    else:
        return {"metric": metric, "total": 0.0, "count": 0, "items": []}

    limit = max(1, min(int(limit), 300))
    rows = q.limit(limit).all()

    return {
        "metric": metric,
        "total": total,
        "count": int(count),
        "items": [_map_item(x) for x in rows],
    }
    

def get_dashboard_banks_ranking(
    db: Session,
    metric: BankMetric = "ingresos",
    scope: BankScope = "month",
    limit: int = 10,
):
    today = date.today()
    start_month = date(today.year, today.month, 1)
    limit = max(1, min(int(limit), 50))

    bank_label = func.coalesce(func.nullif(func.trim(AR.banco), ""), literal("SIN BANCO")).label("banco")

    if metric == "ingresos":
        # Ingreso = pagado (importe) según updated_at
        q = (
            db.query(
                bank_label,
                func.coalesce(func.sum(AR.importe), 0).label("monto"),
                func.count(AR.id).label("docs"),
            )
            .filter(
                AR.estado.isnot(None),
                func.lower(AR.estado) == "pagado",
                AR.updated_at.isnot(None),
            )
        )
        if scope == "month":
            q = q.filter(
                func.date(AR.updated_at) >= start_month,
                func.date(AR.updated_at) <= today,
            )

    else:
        # "saldo" = pendiente por cobrar
        q = (
            db.query(
                bank_label,
                func.coalesce(func.sum(AR.saldo), 0).label("monto"),
                func.count(AR.id).label("docs"),
            )
            .filter(AR.saldo.isnot(None), AR.saldo > 0)
        )

    rows = (
        q.group_by(bank_label)
        .order_by(func.coalesce(func.sum(AR.importe if metric == "ingresos" else AR.saldo), 0).desc())
        .limit(limit)
        .all()
    )

    return {
        "metric": metric,
        "scope": scope,
        "items": [
            {
                "banco": r.banco,
                "monto": _to_float(r.monto),
                "docs": int(r.docs or 0),
            }
            for r in rows
        ],
    }