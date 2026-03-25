from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Optional, Any, Dict, List, Tuple
import io
import re
import unicodedata
import logging

import pandas as pd
from fastapi import UploadFile
from sqlalchemy import or_, func
from sqlalchemy.orm import Session

from app.models.account_receivable import AccountReceivable
from app.models.client import Client
from app.models.vendedores import Vendedor
from app.services.smtp_sender import send_email_smtp
from app.models.statement_send_log import StatementSendLog

logger = logging.getLogger("accounts_receivable_crud")

BLOCKED_OBS_FULL = "CANCELA EN 8VO DIA. DEBEMOS PAGAR NOSOTROS"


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
        s = s.replace(",", "")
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

    if isinstance(x, (date, datetime, pd.Timestamp)):
        return pd.to_datetime(x).date()

    if isinstance(x, (int, float)) and pd.notna(x):
        try:
            if x > 30000:
                return pd.to_datetime(x, unit="D", origin="1899-12-30").date()
        except Exception:
            return None

    s = str(x).strip()
    if not s:
        return None

    try:
        if "/" in s:
            return pd.to_datetime(s, dayfirst=True, errors="raise").date()
        return pd.to_datetime(s, errors="raise").date()
    except Exception:
        return None


def _strip_accents(s: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFD", s or "")
        if unicodedata.category(ch) != "Mn"
    )


def _norm_name(s: Optional[str]) -> str:
    if not s:
        return ""
    s = _strip_accents(str(s).upper().strip())
    s = re.sub(r"[^\w\s&/-]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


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
    return " ".join(str(s or "").strip().upper().split())


def _extract_vendor_code(text: str) -> Optional[str]:
    t = _norm_vendor_token(text)

    if re.fullmatch(r"\d{5}", t):
        return t

    m = re.search(r"(\d{5})", t)
    if m:
        return m.group(1)

    return None


def _find_vendedor_id(db: Session, vend_val: Optional[str]) -> Optional[int]:
    if not vend_val:
        return None

    raw = _norm_vendor_token(vend_val)
    if not raw:
        return None

    code = _extract_vendor_code(raw)
    if code:
        v = db.query(Vendedor).filter(Vendedor.codigo == code).first()
        if v:
            return v.id

    v = (
        db.query(Vendedor)
        .filter(
            func.upper(
                func.trim(func.concat(Vendedor.nombres, " ", Vendedor.apellidos))
            ) == raw
        )
        .first()
    )
    if v:
        return v.id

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


def _find_client_exact(
    db: Session,
    nombre: Optional[str],
    ruc: Optional[str] = None,
) -> Optional[Client]:
    ruc = (ruc or "").strip()
    if ruc:
        c = db.query(Client).filter(Client.ruc == ruc).first()
        if c:
            return c

    nombre_norm = _norm_name(nombre)
    if not nombre_norm:
        return None

    return db.query(Client).filter(Client.razon_social_norm == nombre_norm).first()


def _normalize_obs_text(value: Optional[str]) -> str:
    if not value:
        return ""
    text = str(value).strip().upper()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = re.sub(r"\s+", " ", text)
    return text


def _is_blocked_statement_obs(value: Optional[str]) -> bool:
    return _normalize_obs_text(value) == _normalize_obs_text(BLOCKED_OBS_FULL)


def _split_statement_items(items: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    active_items: List[Dict[str, Any]] = []
    blocked_items: List[Dict[str, Any]] = []

    for it in items:
        if _is_blocked_statement_obs(it.get("observaciones")):
            blocked_items.append(it)
        else:
            active_items.append(it)

    logger.info(
        "[statement.split] total=%s active=%s blocked=%s blocked_obs=%s",
        len(items),
        len(active_items),
        len(blocked_items),
        BLOCKED_OBS_FULL,
    )

    if blocked_items:
        for it in blocked_items[:20]:
            logger.info(
                "[statement.blocked.item] id=%s doc=%s unico=%s banco=%s saldo=%s obs=%s",
                it.get("id"),
                it.get("nro_letra_factura"),
                it.get("nro_unico"),
                it.get("banco"),
                it.get("saldo"),
                it.get("observaciones"),
            )

    return active_items, blocked_items


def _sum_statement_summary(items: List[Dict[str, Any]]) -> Dict[str, float]:
    summary_dec = {
        "Pagado": Decimal("0.00"),
        "Vencido": Decimal("0.00"),
        "Por vencer": Decimal("0.00"),
        "Vigente": Decimal("0.00"),
        "Anulado": Decimal("0.00"),
    }

    for it in items:
        estado = str(it.get("estado") or "Vigente")
        saldo = Decimal(str(it.get("saldo") or 0))
        if estado not in summary_dec:
            estado = "Vigente"
        summary_dec[estado] += saldo

    total_saldo = sum((Decimal(str(i.get("saldo") or 0)) for i in items), Decimal("0.00"))

    result = {
        "pagado": float(summary_dec["Pagado"]),
        "vencido": float(summary_dec["Vencido"]),
        "por_vencer": float(summary_dec["Por vencer"]),
        "vigente": float(summary_dec["Vigente"]),
        "anulado": float(summary_dec["Anulado"]),
        "total_saldo": float(total_saldo),
        "count": len(items),
    }

    logger.info(
        "[statement.summary] count=%s total=%s vencido=%s por_vencer=%s vigente=%s pagado=%s anulado=%s",
        result["count"],
        result["total_saldo"],
        result["vencido"],
        result["por_vencer"],
        result["vigente"],
        result["pagado"],
        result["anulado"],
    )

    return result


def _build_statement_banks_summary(items: List[Dict[str, Any]]) -> Tuple[str, str]:
    counts: Dict[str, int] = {}

    for it in items:
        bank = _safe_str(it.get("banco")) or "SIN BANCO"
        counts[bank] = counts.get(bank, 0) + 1

    banks_sorted = sorted(counts.items(), key=lambda x: x[0].lower())

    banks_only = ", ".join(bank for bank, _ in banks_sorted) if banks_sorted else "-"
    banks_with_count = " | ".join(f"{bank} ({qty})" for bank, qty in banks_sorted) if banks_sorted else "-"

    logger.info(
        "[statement.banks] unique=%s banks_only=%s banks_with_count=%s",
        len(banks_sorted),
        banks_only,
        banks_with_count,
    )

    return banks_only, banks_with_count


def _serialize_ar(
    ar: AccountReceivable,
    c: Optional[Client],
    v: Optional[Vendedor],
) -> Dict[str, Any]:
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
# LIST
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
                Client.razon_social.ilike(like),
                Client.ruc.ilike(like),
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

    logger.info("[list_ar] returned_rows=%s", len(rows))
    return [_serialize_ar(ar, c, v) for (ar, c, v) in rows]


# -------------------------
# CREATE
# -------------------------
def create_account_receivable(db: Session, payload):
    data = payload.model_dump() if hasattr(payload, "model_dump") else dict(payload)

    nombre = data.get("nombre_aceptante") or ""
    data["nombre_aceptante_norm"] = _norm_name(nombre)

    client_id = data.get("client_id")
    if client_id:
        c = db.query(Client).filter(Client.id == client_id).first()
        if c:
            data["nombre_aceptante"] = c.razon_social
            data["nombre_aceptante_norm"] = c.razon_social_norm

    if data.get("saldo") is None and data.get("importe") is not None:
        data["saldo"] = data["importe"]

    row = AccountReceivable(**data)
    db.add(row)
    db.commit()
    db.refresh(row)

    logger.info("[create_ar] created id=%s client_id=%s", row.id, row.client_id)
    return row


# -------------------------
# UPDATE
# -------------------------
def update_account_receivable(
    db: Session,
    ar_id: int,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    obj = db.query(AccountReceivable).filter(AccountReceivable.id == ar_id).first()
    if not obj:
        raise ValueError("Cuenta por cobrar no existe")

    data = payload.model_dump() if hasattr(payload, "model_dump") else dict(payload or {})

    apply_to_similar = bool(data.pop("apply_to_similar", False))
    data.pop("client_ruc", None)

    old_nombre = obj.nombre_aceptante
    old_nombre_norm = obj.nombre_aceptante_norm

    if "vencimiento" in data:
        if data["vencimiento"] in ("", None):
            data["vencimiento"] = None
        else:
            d = _to_date(data["vencimiento"])
            if d is not None:
                data["vencimiento"] = d
            else:
                data.pop("vencimiento", None)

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

    selected_client = None
    if data.get("client_id"):
        try:
            client_id = int(data["client_id"])
        except Exception:
            client_id = None

        if client_id:
            selected_client = db.query(Client).filter(Client.id == client_id).first()
            if selected_client:
                data["client_id"] = selected_client.id
                data["nombre_aceptante"] = selected_client.razon_social
                data["nombre_aceptante_norm"] = selected_client.razon_social_norm
    elif "nombre_aceptante" in data and data["nombre_aceptante"] is not None:
        data["nombre_aceptante_norm"] = _norm_name(data.get("nombre_aceptante"))

    for k, v in data.items():
        if hasattr(obj, k):
            setattr(obj, k, v)

    if getattr(obj, "saldo", None) is None and getattr(obj, "importe", None) is not None:
        obj.saldo = obj.importe

    if getattr(obj, "estado", None) and str(obj.estado).lower() == "pagado":
        obj.saldo = Decimal("0.00")

    if getattr(obj, "saldo", None) == Decimal("0.00"):
        obj.estado = "Pagado"

    mass_updated = 0

    if apply_to_similar and selected_client:
        similars = (
            db.query(AccountReceivable)
            .filter(
                AccountReceivable.id != obj.id,
                or_(
                    AccountReceivable.nombre_aceptante_norm == old_nombre_norm,
                    func.upper(func.trim(AccountReceivable.nombre_aceptante))
                    == func.upper(func.trim(old_nombre)),
                ),
            )
            .all()
        )

        for row in similars:
            row.client_id = selected_client.id
            row.nombre_aceptante = selected_client.razon_social
            row.nombre_aceptante_norm = selected_client.razon_social_norm
            mass_updated += 1

    db.commit()
    db.refresh(obj)

    current_client = db.query(Client).filter(Client.id == obj.client_id).first() if obj.client_id else None
    current_vendor = db.query(Vendedor).filter(Vendedor.id == obj.vendedor_id).first() if obj.vendedor_id else None

    logger.info("[update_ar] id=%s mass_updated=%s", ar_id, mass_updated)

    return {
        "ok": True,
        "item": _serialize_ar(obj, current_client, current_vendor),
        "mass_updated": mass_updated,
        "message": (
            f"Cambios guardados. Se actualizaron {mass_updated} registros similares."
            if mass_updated > 0
            else "Cambios guardados."
        ),
    }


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
        return {
            "message": "Excel vacío",
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
            "linked_clients": 0,
        }

    if header_row < 0 or header_row >= len(df):
        return {
            "message": f"header_row inválido: {header_row}",
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
            "linked_clients": 0,
        }

    raw_header = df.iloc[header_row].tolist()
    start_col = _find_start_col(raw_header)

    cols_raw = df.iloc[header_row, start_col:].tolist()
    cols = [str(c).strip() for c in cols_raw]

    data = df.iloc[header_row + 1:, start_col:].copy()
    data.columns = cols

    vendor_col = _pick_vendor_col(cols, vendor_column)

    inserted = 0
    updated = 0
    skipped = 0
    linked_clients = 0

    norm_cols = {_norm_header(c): c for c in cols}

    def col(name_norm: str) -> str:
        return norm_cols.get(name_norm, "")

    def col_contains(part: str) -> str:
        part = _norm_header(part)
        for nk, original in norm_cols.items():
            if part in nk:
                return original
        return ""

    c_nombre = col("nombre aceptante")
    c_venc = col("vencimiento")
    c_imp = col("importe")
    c_cond = col("condicion") or col_contains("condic")
    c_banco = col("banco")
    c_unico = col("n° unico") or col("n unico")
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
            "linked_clients": 0,
            "columns_used": {
                "nombre": c_nombre,
                "vencimiento": c_venc,
                "importe": c_imp,
                "vendor_col": vendor_col,
            },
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

        matched_client = _find_client_exact(db, nombre=nombre)
        client_id = matched_client.id if matched_client else None
        nombre_final = matched_client.razon_social if matched_client else nombre
        nombre_norm_final = matched_client.razon_social_norm if matched_client else _norm_name(nombre)

        if matched_client:
            linked_clients += 1

        payload = {
            "client_id": client_id,
            "condicion": _safe_str(r.get(c_cond)) if c_cond else None,
            "banco": _safe_str(r.get(c_banco)) if c_banco else None,
            "nro_unico": _safe_str(r.get(c_unico)) if c_unico else None,
            "nro_letra_factura": _safe_str(r.get(c_doc)) if c_doc else None,
            "nombre_aceptante": nombre_final,
            "nombre_aceptante_norm": nombre_norm_final,
            "vencimiento": venc,
            "moneda": _safe_str(r.get(c_mon)) if c_mon else None,
            "importe": imp,
            "saldo": imp,
            "estado": _safe_str(r.get(c_est)) if c_est else "Vigente",
            "observaciones": _safe_str(r.get(c_obs)) if c_obs else None,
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

    logger.info(
        "[import_ar] inserted=%s updated=%s skipped=%s linked_clients=%s",
        inserted,
        updated,
        skipped,
        linked_clients,
    )

    return {
        "message": "Importación completada",
        "inserted": inserted,
        "updated": updated,
        "skipped": skipped,
        "linked_clients": linked_clients,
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


def purge_all_accounts_receivable(db: Session):
    deleted = db.query(AccountReceivable).delete(synchronize_session=False)
    db.commit()
    logger.warning("[purge_all_ar] deleted=%s", deleted)
    return {
        "ok": True,
        "deleted": deleted,
        "message": f"Se eliminaron {deleted} registros correctamente.",
    }


# -------------------------
# ESTADO DE CUENTA
# -------------------------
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


def _fmt_money(n: Any) -> str:
    try:
        return f"{Decimal(str(n or 0)):.2f}"
    except Exception:
        return "0.00"


def _build_statement_html(preview: Dict[str, Any]) -> str:
    client = preview["client"]
    summary = preview["summary"]
    items = preview["items"]
    blocked_summary = preview.get("blocked_summary") or {}

    banks_only, banks_with_count = _build_statement_banks_summary(items)

    logger.info(
        "[statement.html] client_id=%s rows=%s total_neto=%s blocked_count=%s blocked_total=%s",
        client.get("id"),
        len(items),
        summary.get("total_saldo"),
        blocked_summary.get("count", 0),
        blocked_summary.get("total_saldo", 0),
    )

    rows_html = ""
    for it in items:
        rows_html += f"""
        <tr>
            <td style="padding:8px;border:1px solid #ddd;">{it.get('nro_letra_factura') or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{it.get('nro_unico') or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{it.get('banco') or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{it.get('vencimiento') or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;">{it.get('estado') or '-'}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">{_fmt_money(it.get('importe'))}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">{_fmt_money(it.get('saldo'))}</td>
        </tr>
        """

    blocked_note_html = ""
    if blocked_summary.get("count", 0) > 0:
        blocked_note_html = f"""
        
        """

    return f"""
    <div style="font-family:Arial,sans-serif;color:#222;">
      <h2>Estado de Cuenta</h2>
      <p><b>Cliente:</b> {client.get('razon_social') or ''}</p>
      <p><b>RUC:</b> {client.get('ruc') or '-'}</p>

      <h3>Resumen</h3>
      <ul>
        <li>Pagado: S/ {_fmt_money(summary.get('pagado'))}</li>
        <li>Vencido: S/ {_fmt_money(summary.get('vencido'))}</li>
        <li>Por vencer: S/ {_fmt_money(summary.get('por_vencer'))}</li>
        <li>Vigente: S/ {_fmt_money(summary.get('vigente'))}</li>
        <li>Anulado: S/ {_fmt_money(summary.get('anulado'))}</li>
        <li>Bancos involucrados: <b>{banks_only}</b></li>
        <li>Distribución por banco: <b>{banks_with_count}</b></li>
        <li><b>Total saldo:</b> S/ {_fmt_money(summary.get('total_saldo'))}</li>
      </ul>

      {blocked_note_html}

      <h3>Detalle</h3>
      <table style="border-collapse:collapse;width:100%;font-size:13px;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="padding:8px;border:1px solid #ddd;">Letra/Factura</th>
            <th style="padding:8px;border:1px solid #ddd;">N° Único</th>
            <th style="padding:8px;border:1px solid #ddd;">Banco</th>
            <th style="padding:8px;border:1px solid #ddd;">Vencimiento</th>
            <th style="padding:8px;border:1px solid #ddd;">Estado</th>
            <th style="padding:8px;border:1px solid #ddd;">Importe</th>
            <th style="padding:8px;border:1px solid #ddd;">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {rows_html}
        </tbody>
      </table>
    </div>
    """


def _build_statement_text(preview: Dict[str, Any]) -> str:
    client = preview["client"]
    summary = preview["summary"]
    items = preview["items"]
    blocked_summary = preview.get("blocked_summary") or {}

    banks_only, banks_with_count = _build_statement_banks_summary(items)

    logger.info(
        "[statement.text] client_id=%s rows=%s total_neto=%s",
        client.get("id"),
        len(items),
        summary.get("total_saldo"),
    )

    lines = [
        "ESTADO DE CUENTA",
        f"Cliente: {client.get('razon_social') or ''}",
        f"RUC: {client.get('ruc') or '-'}",
        "",
        "RESUMEN",
        f"Pagado: S/ {_fmt_money(summary.get('pagado'))}",
        f"Vencido: S/ {_fmt_money(summary.get('vencido'))}",
        f"Por vencer: S/ {_fmt_money(summary.get('por_vencer'))}",
        f"Vigente: S/ {_fmt_money(summary.get('vigente'))}",
        f"Anulado: S/ {_fmt_money(summary.get('anulado'))}",
        f"Bancos involucrados: {banks_only}",
        f"Distribución por banco: {banks_with_count}",
        f"Total saldo: S/ {_fmt_money(summary.get('total_saldo'))}",
    ]

    if blocked_summary.get("count", 0) > 0:
        lines.extend([
            "",
            "EXCLUSIONES",
            f"Observación excluida: {blocked_summary.get('obs_text')}",
            f"Documentos excluidos: {blocked_summary.get('count')}",
            f"Saldo excluido: S/ {_fmt_money(blocked_summary.get('total_saldo'))}",
        ])

    lines.extend([
        "",
        "DETALLE",
    ])

    for it in items:
        lines.append(
            f"- {it.get('nro_letra_factura') or '-'} | "
            f"{it.get('nro_unico') or '-'} | "
            f"Banco: {it.get('banco') or '-'} | "
            f"Vence: {it.get('vencimiento') or '-'} | "
            f"Estado: {it.get('estado') or '-'} | "
            f"Saldo: S/ {_fmt_money(it.get('saldo'))}"
        )

    return "\n".join(lines)


def get_client_statement_preview(db: Session, client_id: int) -> Dict[str, Any]:
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise ValueError("Cliente no existe")

    rows = (
        db.query(AccountReceivable)
        .filter(AccountReceivable.client_id == client_id)
        .order_by(AccountReceivable.vencimiento.asc(), AccountReceivable.id.asc())
        .all()
    )

    logger.info(
        "[statement.preview.start] client_id=%s razon_social=%s total_rows_db=%s",
        client_id,
        client.razon_social,
        len(rows),
    )

    all_items: List[Dict[str, Any]] = []

    for r in rows:
        estado_calc = _display_status_for_statement(r)
        saldo = r.saldo if r.saldo is not None else r.importe or Decimal("0.00")
        importe = r.importe or Decimal("0.00")

        item = {
            "id": r.id,
            "nro_unico": r.nro_unico,
            "nro_letra_factura": r.nro_letra_factura,
            "banco": r.banco,
            "condicion": r.condicion,
            "vencimiento": r.vencimiento.isoformat() if r.vencimiento else None,
            "moneda": r.moneda,
            "importe": float(importe),
            "saldo": float(saldo),
            "estado": estado_calc,
            "observaciones": r.observaciones,
        }
        all_items.append(item)

    send_items, blocked_items = _split_statement_items(all_items)

    summary = _sum_statement_summary(send_items)
    all_summary = _sum_statement_summary(all_items)

    blocked_summary = {
        "obs_text": BLOCKED_OBS_FULL,
        "count": len(blocked_items),
        "total_importe": float(
            sum((Decimal(str(i.get("importe") or 0)) for i in blocked_items), Decimal("0.00"))
        ),
        "total_saldo": float(
            sum((Decimal(str(i.get("saldo") or 0)) for i in blocked_items), Decimal("0.00"))
        ),
    }

    logger.info(
        "[statement.preview.end] client_id=%s total_all=%s total_blocked=%s total_send=%s count_all=%s count_blocked=%s count_send=%s",
        client_id,
        all_summary.get("total_saldo"),
        blocked_summary.get("total_saldo"),
        summary.get("total_saldo"),
        all_summary.get("count"),
        blocked_summary.get("count"),
        summary.get("count"),
    )

    return {
        "client": {
            "id": client.id,
            "ruc": client.ruc,
            "razon_social": client.razon_social,
            "email": client.primary_email,
            "phone": getattr(client, "telefono", None),
        },
        "summary": summary,
        "all_summary": all_summary,
        "blocked_summary": blocked_summary,
        "send_control": get_client_statement_send_status(db, client_id),
        "items": send_items,
        "blocked_items": blocked_items,
    }


# -------------------------
# CONTROL DE ENVÍO MENSUAL DE ESTADO DE CUENTA
# -------------------------
def _current_statement_period() -> tuple[int, int]:
    today = date.today()
    return today.year, today.month


def _get_statement_log_for_month(db: Session, client_id: int, year: int, month: int) -> Optional[StatementSendLog]:
    return (
        db.query(StatementSendLog)
        .filter(
            StatementSendLog.client_id == client_id,
            StatementSendLog.year == year,
            StatementSendLog.month == month,
        )
        .first()
    )


def _get_last_statement_log(db: Session, client_id: int) -> Optional[StatementSendLog]:
    return (
        db.query(StatementSendLog)
        .filter(StatementSendLog.client_id == client_id)
        .order_by(StatementSendLog.sent_at.desc(), StatementSendLog.id.desc())
        .first()
    )


def get_client_statement_send_status(db: Session, client_id: int) -> Dict[str, Any]:
    year, month = _current_statement_period()

    month_log = _get_statement_log_for_month(db, client_id, year, month)
    last_log = _get_last_statement_log(db, client_id)

    status = {
        "year": year,
        "month": month,
        "already_sent_this_month": bool(month_log),
        "sent_this_month_at": month_log.sent_at.isoformat() if month_log and month_log.sent_at else None,
        "last_sent_at": last_log.sent_at.isoformat() if last_log and last_log.sent_at else None,
        "last_to_email": last_log.to_email if last_log else None,
        "last_subject": last_log.subject if last_log else None,
        "last_forced": bool(last_log.forced) if last_log else False,
    }

    logger.info(
        "[statement.status] client_id=%s already_sent_this_month=%s last_sent_at=%s",
        client_id,
        status["already_sent_this_month"],
        status["last_sent_at"],
    )

    return status


def send_client_statement_email(db: Session, client_id: int, force: bool = False) -> Dict[str, Any]:
    logger.info(
        "[statement.send.start] client_id=%s force=%s blocked_obs=%s",
        client_id,
        force,
        BLOCKED_OBS_FULL,
    )

    preview = get_client_statement_preview(db, client_id)
    client = preview["client"]

    to_email = (client.get("email") or "").strip()
    if not to_email:
        raise ValueError("El cliente no tiene correo principal registrado")

    year, month = _current_statement_period()
    existing_month_log = _get_statement_log_for_month(db, client_id, year, month)

    if existing_month_log and not force:
        raise ValueError("Este estado de cuenta ya fue enviado este mes. Usa force=true para reenviar.")

    banks_only, _banks_with_count = _build_statement_banks_summary(preview["items"])
    blocked_summary = preview.get("blocked_summary") or {}
    summary = preview.get("summary") or {}

    subject = (
        f"Estado de Cuenta - {client.get('razon_social') or 'Cliente'} | "
        f"Bancos: {banks_only} | "
        f"Saldo neto: S/ {_fmt_money(summary.get('total_saldo'))}"
    )

    logger.info(
        "[statement.send.payload] client_id=%s to=%s total_neto=%s total_blocked=%s count_send=%s count_blocked=%s subject=%s",
        client_id,
        to_email,
        summary.get("total_saldo"),
        blocked_summary.get("total_saldo"),
        len(preview.get("items") or []),
        blocked_summary.get("count", 0),
        subject,
    )

    body_html = _build_statement_html(preview)
    body_text = _build_statement_text(preview)

    logger.info(
        "[statement.send.rendered] client_id=%s html_len=%s text_len=%s",
        client_id,
        len(body_html or ""),
        len(body_text or ""),
    )

    send_email_smtp(
        db,
        to_emails=[to_email],
        subject=subject,
        body_text=body_text,
        body_html=body_html,
    )

    logger.info("[statement.send.smtp_ok] client_id=%s to=%s", client_id, to_email)

    now_ts = datetime.now()

    if existing_month_log:
        existing_month_log.to_email = to_email
        existing_month_log.subject = subject
        existing_month_log.forced = True
        existing_month_log.sent_at = now_ts
        log_row = existing_month_log
        action = "reenviado"
    else:
        log_row = StatementSendLog(
            client_id=client_id,
            year=year,
            month=month,
            to_email=to_email,
            subject=subject,
            forced=bool(force),
            sent_at=now_ts,
        )
        db.add(log_row)
        action = "enviado"

    db.commit()
    db.refresh(log_row)

    logger.info(
        "[statement.send.end] client_id=%s action=%s send_log_id=%s total_neto=%s",
        client_id,
        action,
        getattr(log_row, "id", None),
        summary.get("total_saldo"),
    )

    return {
        "ok": True,
        "message": f"Estado de cuenta {action} a {to_email}",
        "client_id": client_id,
        "email": to_email,
        "force": bool(force),
        "blocked_summary": blocked_summary,
        "send_control": get_client_statement_send_status(db, client_id),
    }