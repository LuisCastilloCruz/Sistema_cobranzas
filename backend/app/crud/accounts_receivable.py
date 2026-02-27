# backend/app/crud/accounts_receivable.py
from __future__ import annotations
from datetime import date, datetime
import io
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Optional, Any, Dict, List, Tuple

import pandas as pd
from fastapi import UploadFile
from sqlalchemy import or_, func
from sqlalchemy.orm import Session

from app.models.account_receivable import AccountReceivable
from app.models.client import Client
from app.models.vendedores import Vendedor


# -------------------------
# Helpers
# -------------------------
def _safe_str(x) -> Optional[str]:
    if x is None:
        return None
    try:
        if pd.isna(x):
            return None
    except Exception:
        pass
    s = str(x).strip()
    return s if s else None



def _to_decimal(x) -> Optional[Decimal]:
    if x is None:
        return None
    try:
        if pd.isna(x):
            return None
    except Exception:
        pass
    try:
        s = str(x).strip().replace(" ", "")
        s = s.replace(",", "")  # asumiendo coma como miles
        return Decimal(s)
    except (InvalidOperation, ValueError):
        return None


def _to_date(x) -> Optional[date]:
    if x is None:
        return None
    try:
        if pd.isna(x):
            return None
    except Exception:
        pass

    # 1) si ya viene como datetime/date/Timestamp
    if isinstance(x, (date, datetime, pd.Timestamp)):
        return pd.to_datetime(x).date()

    # 2) si viene como número (serial Excel tipo 46070)
    if isinstance(x, (int, float)) and pd.notna(x):
        try:
            # Excel serial: origen 1899-12-30
            if x > 30000:  # típico para fechas modernas
                return pd.to_datetime(x, unit="D", origin="1899-12-30").date()
        except Exception:
            return None

    # 3) si viene como string: soporta dd/mm/yyyy
    s = str(x).strip()
    if not s:
        return None

    try:
        # si tiene "/" asumimos formato LATAM (dd/mm)
        if "/" in s:
            return pd.to_datetime(s, dayfirst=True, errors="raise").date()

        # ISO yyyy-mm-dd o parse normal
        return pd.to_datetime(s, errors="raise").date()
    except Exception:
        return None


def _norm_name(s: Optional[str]) -> str:
    if not s:
        return ""
    return " ".join(s.strip().upper().split())


def _norm_header(s: Any) -> str:
    t = str(s or "").strip().lower()
    t = (
        t.replace("á", "a")
        .replace("é", "e")
        .replace("í", "i")
        .replace("ó", "o")
        .replace("ú", "u")
        .replace("ü", "u")
        .replace("ñ", "n")
    )
    while "  " in t:
        t = t.replace("  ", " ")
    return t


def _find_start_col(header_row) -> int:
    for i, v in enumerate(header_row):
        s = _safe_str(v)
        if s:
            return i
    return 0


def _pick_vendor_col(cols, vendor_column: str) -> str:
    if vendor_column and vendor_column in cols:
        return vendor_column

    norm_map = {c: _norm_header(c) for c in cols}
    for c, n in norm_map.items():
        if n == "vendedores" or n == "vendedor" or "vendedor" in n:
            return c

    return ""


def _norm_vendor_token(s: str) -> str:
    # MAYUS + sin dobles espacios
    return " ".join(str(s or "").strip().upper().split())


def _extract_vendor_code(text: str) -> Optional[str]:
    """
    Intenta sacar codigo tipo 00001 desde textos como:
    "00001", "00001 - JEMY", "V:00001", "COD 00001", etc.
    """
    t = _norm_vendor_token(text)

    # 1) si es exactamente 5 digitos
    if re.fullmatch(r"\d{5}", t):
        return t

    # 2) buscar 5 digitos dentro
    m = re.search(r"(\d{5})", t)
    if m:
        return m.group(1)

    return None


def _find_vendedor_id(db: Session, vend_val: Optional[str]) -> Optional[int]:
    """
    Resuelve vendedor_id desde la columna del Excel.
    Prioridad:
      1) codigo (00001)
      2) match exacto "NOMBRES APELLIDOS"
      3) LIKE en nombres/apellidos
    """
    if not vend_val:
        return None

    raw = _norm_vendor_token(vend_val)
    if not raw:
        return None

    # 1) codigo
    code = _extract_vendor_code(raw)
    if code:
        v = db.query(Vendedor).filter(Vendedor.codigo == code).first()
        if v:
            return v.id

    # 2) exacto por "NOMBRES APELLIDOS" (normalizado, mayus)
    # Nota: hacemos la comparación en SQL con upper+trim+concat
    v = (
        db.query(Vendedor)
        .filter(
            func.upper(
                func.trim(func.concat(Vendedor.nombres, " ", Vendedor.apellidos))
            )
            == raw
        )
        .first()
    )
    if v:
        return v.id

    # 3) LIKE por nombres o apellidos
    like = f"%{raw}%"
    v = (
        db.query(Vendedor)
        .filter(
            or_(
                func.upper(Vendedor.nombres).ilike(like),
                func.upper(Vendedor.apellidos).ilike(like),
            )
        )
        .first()
    )
    return v.id if v else None


def _serialize_ar(ar: AccountReceivable, c: Optional[Client], v: Optional[Vendedor]) -> Dict[str, Any]:
    """
    Devuelve dict para el front con:
    - client_id FK real
    - client_ruc
    - nombre_aceptante (si hay cliente, usa su razon_social)
    - vendedor_id + vendedor{telefono...} (para WhatsApp)
    """
    client_id = getattr(ar, "client_id", None)
    client_ruc = getattr(c, "ruc", None) if c else None
    client_name = getattr(c, "razon_social", None) if c else None

    vendedor_dict = None
    if v:
        vendedor_dict = {
            "id": v.id,
            "codigo": v.codigo,
            "nombres": v.nombres,
            "apellidos": v.apellidos,
            "telefono": v.telefono,
            "email": v.email,
            "activo": v.activo,
        }

    return {
        "id": ar.id,
        "client_id": client_id,
        "client_ruc": (client_ruc or None),
        "nombre_aceptante": (client_name or ar.nombre_aceptante),
        "condicion": ar.condicion,
        "banco": ar.banco,
        "nro_unico": ar.nro_unico,
        "nro_letra_factura": ar.nro_letra_factura,
        "vencimiento": ar.vencimiento,
        "moneda": ar.moneda,
        "importe": ar.importe,
        "saldo": ar.saldo,
        "estado": ar.estado,
        "observaciones": ar.observaciones,
        "vendedor_id": getattr(ar, "vendedor_id", None),
        "vendedor": vendedor_dict,
    }


# -------------------------
# LIST (JOIN a Client y Vendedor)
# -------------------------
def list_accounts_receivable(
    db: Session,
    q: str = "",
    status: str = "",
    bank: str = "",
    currency: str = "",
    seller: str = "",
    due_from: str = "",
    due_to: str = "",
    min_amount: str = "",
    max_amount: str = "",
) -> List[Dict[str, Any]]:
    query = (
        db.query(AccountReceivable, Client, Vendedor)
        .outerjoin(Client, Client.id == AccountReceivable.client_id)
        .outerjoin(Vendedor, Vendedor.id == AccountReceivable.vendedor_id)
    )

    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                AccountReceivable.nombre_aceptante.ilike(like),
                AccountReceivable.nro_letra_factura.ilike(like),
                AccountReceivable.nro_unico.ilike(like),
                AccountReceivable.banco.ilike(like),
                AccountReceivable.condicion.ilike(like),
                # client
                Client.razon_social.ilike(like),
                Client.ruc.ilike(like),
                # vendedor
                Vendedor.nombres.ilike(like),
                Vendedor.apellidos.ilike(like),
                Vendedor.telefono.ilike(like),
            )
        )

    if status:
        query = query.filter(AccountReceivable.estado == status)

    if bank:
        query = query.filter(AccountReceivable.banco.ilike(f"%{bank.strip()}%"))

    if currency:
        query = query.filter(AccountReceivable.moneda.ilike(f"%{currency.strip()}%"))

    # seller: solo vendedor real
    if seller:
        s_like = f"%{seller.strip()}%"
        query = query.filter(
            or_(
                Vendedor.nombres.ilike(s_like),
                Vendedor.apellidos.ilike(s_like),
                Vendedor.codigo.ilike(s_like),
            )
        )

    df = _to_date(due_from) if due_from else None
    dt = _to_date(due_to) if due_to else None
    if df:
        query = query.filter(AccountReceivable.vencimiento >= df)
    if dt:
        query = query.filter(AccountReceivable.vencimiento <= dt)

    if min_amount:
        try:
            query = query.filter(AccountReceivable.importe >= Decimal(min_amount))
        except Exception:
            pass

    if max_amount:
        try:
            query = query.filter(AccountReceivable.importe <= Decimal(max_amount))
        except Exception:
            pass

    rows: List[Tuple[AccountReceivable, Optional[Client], Optional[Vendedor]]] = (
        query.order_by(AccountReceivable.vencimiento.asc()).all()
    )

    return [_serialize_ar(ar, c, v) for (ar, c, v) in rows]


# -------------------------
# CREATE
# -------------------------
def create_account_receivable(db: Session, payload):
    data = payload.model_dump() if hasattr(payload, "model_dump") else dict(payload)

    nombre = data.get("nombre_aceptante") or ""
    data["nombre_aceptante_norm"] = _norm_name(nombre)

    if data.get("saldo") is None and data.get("importe") is not None:
        data["saldo"] = data["importe"]

    row = AccountReceivable(**data)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


# -------------------------
# UPDATE (PUT /accounts-receivable/{id})
# -------------------------
def update_account_receivable(db: Session, ar_id: int, payload: Dict[str, Any]) -> AccountReceivable:
    obj = db.query(AccountReceivable).filter(AccountReceivable.id == ar_id).first()
    if not obj:
        raise ValueError("Cuenta por cobrar no existe")

    data = payload.model_dump() if hasattr(payload, "model_dump") else dict(payload or {})

    # UI-only
    data.pop("client_ruc", None)

    # parse fecha
    if "vencimiento" in data:
        if data["vencimiento"] in ("", None):
            data["vencimiento"] = None
        else:
            d = _to_date(data["vencimiento"])
            if d is not None:
                data["vencimiento"] = d
            else:
                data.pop("vencimiento", None)

    # parse decimales
    if "importe" in data:
        if data["importe"] in ("", None):
            data["importe"] = None
        else:
            data["importe"] = _to_decimal(data["importe"])

    if "saldo" in data:
        if data["saldo"] in ("", None):
            data["saldo"] = None
        else:
            data["saldo"] = _to_decimal(data["saldo"])

    # normaliza nombre
    if "nombre_aceptante" in data and data["nombre_aceptante"] is not None:
        data["nombre_aceptante_norm"] = _norm_name(data.get("nombre_aceptante"))

    # aplica cambios
    for k, v in data.items():
        if hasattr(obj, k):
            setattr(obj, k, v)

    if getattr(obj, "saldo", None) is None and getattr(obj, "importe", None) is not None:
        obj.saldo = obj.importe
        
    # -------------------------
    # Auto reglas de negocio
    # -------------------------

    # Si lo marcan como Pagado -> saldo = 0
    if getattr(obj, "estado", None) and str(obj.estado).lower() == "pagado":
        obj.saldo = Decimal("0.00")

    # Si saldo queda en 0 -> estado = Pagado
    if getattr(obj, "saldo", None) == Decimal("0.00"):
        obj.estado = "Pagado"

    db.commit()
    db.refresh(obj)
    return obj


# -------------------------
# IMPORT EXCEL
# -------------------------
async def import_accounts_receivable_excel(
    db: Session,
    file: UploadFile,
    header_row: int = 11,
    vendor_column: str = "",
):
    content = await file.read()
    df = pd.read_excel(io.BytesIO(content), header=None)

    if df.empty:
        return {"message": "Excel vacío", "inserted": 0, "updated": 0, "skipped": 0}

    if header_row < 0 or header_row >= len(df):
        return {"message": f"header_row inválido: {header_row}", "inserted": 0, "updated": 0, "skipped": 0}

    raw_header = df.iloc[header_row].tolist()
    start_col = _find_start_col(raw_header)

    cols_raw = df.iloc[header_row, start_col:].tolist()
    cols = [str(c).strip() for c in cols_raw]

    data = df.iloc[header_row + 1 :, start_col:].copy()
    data.columns = cols

    vendor_col = _pick_vendor_col(cols, vendor_column)

    inserted = 0
    updated = 0
    skipped = 0

    norm_cols = {_norm_header(c): c for c in cols}

    def col(name_norm: str) -> str:
        return norm_cols.get(name_norm, "")

    c_nombre = col("nombre aceptante")
    c_venc = col("vencimiento")
    c_imp = col("importe")
    def col_contains(part: str) -> str:
        part = _norm_header(part)
        for nk, original in norm_cols.items():
            if part in nk:
                return original
        return ""

    c_cond = col("condicion") or col_contains("condic")
    c_banco = col("banco")
    c_unico = col("n° unico") or col("n° unico") or col("n unico") or col("n unico")
    c_doc = col("n° letra/factura") or col("n letra/factura") or col("letra/factura")
    c_mon = col("moneda")
    c_est = col("estado")
    c_obs = col("observaciones")

    if not c_nombre or not c_venc or not c_imp:
        return {
            "message": "No encontré columnas mínimas (Nombre Aceptante, Vencimiento, Importe). Revisa header_row/start_col.",
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
            "columns_used": {"nombre": c_nombre, "vencimiento": c_venc, "importe": c_imp, "vendor_col": vendor_col},
            "start_col": start_col,
            "header_row": header_row,
        }

    for _, r in data.iterrows():
        nombre = _safe_str(r.get(c_nombre))
        venc = _to_date(r.get(c_venc))
        imp = _to_decimal(r.get(c_imp))

        if not nombre or not venc or imp is None:
            skipped += 1
            continue

        vend_val = _safe_str(r.get(vendor_col)) if vendor_col else None
        vendedor_id = _find_vendedor_id(db, vend_val) if vend_val else None

        payload = {
            "condicion": _safe_str(r.get(c_cond)) if c_cond else None,
            "banco": _safe_str(r.get(c_banco)) if c_banco else None,
            "nro_unico": _safe_str(r.get(c_unico)) if c_unico else None,
            "nro_letra_factura": _safe_str(r.get(c_doc)) if c_doc else None,
            "nombre_aceptante": nombre,
            "nombre_aceptante_norm": _norm_name(nombre),
            "vencimiento": venc,
            "moneda": _safe_str(r.get(c_mon)) if c_mon else None,
            "importe": imp,
            "saldo": imp,
            "estado": _safe_str(r.get(c_est)) if c_est else "Vigente",
            "observaciones": _safe_str(r.get(c_obs)) if c_obs else None,

            # ✅ ahora guardas FK real
            "vendedor_id": vendedor_id,
        }

        existing = None
        if payload["nro_unico"] or payload["nro_letra_factura"]:
            existing = (
                db.query(AccountReceivable)
                .filter(
                    AccountReceivable.nro_unico == payload["nro_unico"],
                    AccountReceivable.nro_letra_factura == payload["nro_letra_factura"],
                    AccountReceivable.vencimiento == payload["vencimiento"],
                )
                .first()
            )

        if existing:
            for k, v in payload.items():
                setattr(existing, k, v)
            updated += 1
        else:
            db.add(AccountReceivable(**payload))
            inserted += 1

    db.commit()
        
    return {
        "message": "Importación completada",
        "inserted": inserted,
        "updated": updated,
        "skipped": skipped,
        "columns_used": {
            "condicion": c_cond,
            "banco": c_banco,
            "nombre": c_nombre,
            "vencimiento": c_venc,
            "importe": c_imp,
            "vendedores": vendor_col,
        },
        "start_col": start_col,
        "header_row": header_row,
    }