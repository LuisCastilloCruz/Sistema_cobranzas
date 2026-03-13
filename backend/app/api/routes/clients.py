from datetime import date
from decimal import Decimal

from fastapi import Query
from sqlalchemy import or_
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.models.client import Client
from app.models.account_receivable import AccountReceivable
from app.core.normalize import normalize_company_name, split_emails, clean_phone

router = APIRouter(prefix="/clients", tags=["clients"])


def _to_float(v) -> float:
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def _display_status_for_statement(row: AccountReceivable) -> str:
    estado_raw = (row.estado or "").strip().lower()
    today = date.today()

    if estado_raw == "pagado":
        return "Pagado"
    if estado_raw == "anulado":
        return "Anulado"

    saldo = row.saldo if row.saldo is not None else row.importe
    saldo_num = Decimal(str(saldo or 0))

    if saldo_num <= Decimal("0"):
        return "Pagado"

    if row.vencimiento:
        if row.vencimiento < today:
            return "Vencido"
        delta = (row.vencimiento - today).days
        if 0 <= delta <= 7:
            return "Por vencer"

    return "Vigente"


@router.get("/")
def list_clients(db: Session = Depends(get_db)):
    return db.query(Client).order_by(Client.id.desc()).limit(5000).all()



@router.get("/search")
def search_clients(
    q: str = Query("", min_length=0),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = (q or "").strip()
    base_query = db.query(Client)

    # ✅ IMPORTANTE:
    # si no hay búsqueda, NO limites antes de calcular deuda
    if not q:
        items = (
            base_query
            .order_by(Client.razon_social.asc())
            .all()
        )
    elif q.isdigit():
        items = (
            base_query
            .filter(
                or_(
                    Client.ruc.ilike(f"%{q}%"),
                    Client.dni.ilike(f"%{q}%"),
                )
            )
            .order_by(Client.razon_social.asc())
            .all()
        )
    else:
        q_norm = normalize_company_name(q)
        items = (
            base_query
            .filter(
                or_(
                    Client.razon_social_norm.ilike(f"%{q_norm}%"),
                    Client.razon_social.ilike(f"%{q}%"),
                    Client.ruc.ilike(f"%{q}%"),
                )
            )
            .order_by(Client.razon_social.asc())
            .all()
        )

    result = []

    for c in items:
        rows = (
            db.query(AccountReceivable)
            .filter(
                or_(
                    AccountReceivable.client_id == c.id,
                    AccountReceivable.nombre_aceptante_norm == c.razon_social_norm,
                )
            )
            .order_by(AccountReceivable.vencimiento.asc(), AccountReceivable.id.asc())
            .all()
        )

        if not rows:
            continue

        summary = {
            "Pagado": Decimal("0.00"),
            "Vencido": Decimal("0.00"),
            "Por vencer": Decimal("0.00"),
            "Vigente": Decimal("0.00"),
            "Anulado": Decimal("0.00"),
        }

        pending_count = 0

        for r in rows:
            estado_calc = _display_status_for_statement(r)
            saldo = r.saldo if r.saldo is not None else r.importe or Decimal("0.00")
            saldo = Decimal(str(saldo or 0))

            summary[estado_calc] += saldo

            if estado_calc in {"Vencido", "Por vencer", "Vigente"} and saldo > 0:
                pending_count += 1

        total_saldo = (
            summary["Vencido"]
            + summary["Por vencer"]
            + summary["Vigente"]
        )

        # ✅ solo clientes con deuda real
        if total_saldo <= Decimal("0.00"):
            continue

        phone = (c.telefono or "").strip()

        result.append({
            "id": c.id,
            "ruc": c.ruc or "",
            "razon_social": c.razon_social or "",
            "email": getattr(c, "primary_email", None) or "",
            "email_primary": getattr(c, "primary_email", None) or "",
            "telefono": phone,
            "phone": phone,
            "summary": {
                "pagado": _to_float(summary["Pagado"]),
                "vencido": _to_float(summary["Vencido"]),
                "por_vencer": _to_float(summary["Por vencer"]),
                "vigente": _to_float(summary["Vigente"]),
                "anulado": _to_float(summary["Anulado"]),
                "total_saldo": _to_float(total_saldo),
                "count": pending_count,
            },
        })

    result.sort(
        key=lambda x: (
            -(x["summary"]["total_saldo"] or 0),
            x["razon_social"] or "",
        )
    )

    return {"items": result[:limit]}


@router.get("/{client_id}")
def get_client(client_id: int, db: Session = Depends(get_db)):
    obj = db.query(Client).filter(Client.id == client_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Cliente no existe")
    return obj


@router.post("/")
def create_client(payload: dict, db: Session = Depends(get_db)):
    razon = (payload.get("razon_social") or "").strip()
    if not razon:
        raise HTTPException(status_code=400, detail="razon_social es requerido")

    razon_norm = normalize_company_name(razon)
    email_raw = (payload.get("email_raw") or "").strip() or None

    obj = Client(
        code=(payload.get("code") or None),
        razon_social=razon,
        razon_social_norm=razon_norm,
        ruc=(payload.get("ruc") or None),
        dni=(payload.get("dni") or None),
        telefono=clean_phone(payload.get("telefono")),
        direccion=(payload.get("direccion") or None),
        email_raw=email_raw,
        emails=split_emails(email_raw),
        estado=(payload.get("estado") or "ACTIVO"),
    )

    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/{client_id}")
def update_client(client_id: int, payload: dict, db: Session = Depends(get_db)):
    obj = db.query(Client).filter(Client.id == client_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Cliente no existe")

    if "razon_social" in payload:
        razon = (payload.get("razon_social") or "").strip()
        if not razon:
            raise HTTPException(status_code=400, detail="razon_social es requerido")
        obj.razon_social = razon
        obj.razon_social_norm = normalize_company_name(razon)

    if "code" in payload:
        obj.code = (payload.get("code") or None)

    if "ruc" in payload:
        obj.ruc = (payload.get("ruc") or None)

    if "dni" in payload:
        obj.dni = (payload.get("dni") or None)

    if "telefono" in payload:
        obj.telefono = clean_phone(payload.get("telefono"))

    if "direccion" in payload:
        obj.direccion = (payload.get("direccion") or None)

    if "estado" in payload:
        obj.estado = (payload.get("estado") or "ACTIVO")

    if "email_raw" in payload:
        email_raw = (payload.get("email_raw") or "").strip() or None
        obj.email_raw = email_raw
        obj.emails = split_emails(email_raw)

    db.commit()
    db.refresh(obj)
    return obj