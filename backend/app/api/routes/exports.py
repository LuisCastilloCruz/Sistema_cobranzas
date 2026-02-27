from io import BytesIO
from datetime import datetime, date
from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from openpyxl import Workbook
from openpyxl.utils import get_column_letter

from app.core.deps import get_db
from app.models.client import Client

router = APIRouter(prefix="/exports", tags=["exports"])


def excel_safe(v: Any):
    """Convierte valores a un formato que openpyxl/Excel soporta."""
    if v is None:
        return None

    # datetime con timezone => convertir a naive
    if isinstance(v, datetime):
        if v.tzinfo is not None:
            return v.replace(tzinfo=None)
        return v

    # date (ok)
    if isinstance(v, date):
        return v

    # dict/list (ej: emails json) => string
    if isinstance(v, (dict, list)):
        return str(v)

    return v


@router.get("/clients")
def export_clients(db: Session = Depends(get_db)):
    clients = db.query(Client).order_by(Client.id.asc()).limit(5000).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "Clientes"

    headers = [
        "id",
        "code",
        "razon_social",
        "razon_social_norm",
        "tipo_documento",
        "ruc",
        "dni",
        "direccion",
        "telefono",
        "fax",
        "email_raw",
        "emails",
        "web",
        "cta_cte",
        "banco",
        "banco_desc",
        "forma_pago",
        "forma_pago_desc",
        "vendedor",
        "vendedor_desc",
        "giro_negocio",
        "giro_negocio_desc",
        "tipo_precio",
        "tipo_precio_desc",
        "descuento",
        "moneda_credito",
        "moneda_nacional",
        "moneda_extranjera",
        "representante",
        "transportista",
        "transportista_desc",
        "zona",
        "zona_desc",
        "auto_digemid",
        "estado",
        "fecha_estado",
        "fecha_registro",
        "fecha_ultima_venta",
        "distrito",
        "provincia",
        "departamento",
        "created_at",
        "updated_at",
    ]

    ws.append(headers)

    for c in clients:
        row = []
        for h in headers:
            row.append(excel_safe(getattr(c, h, None)))
        ws.append(row)

    # autosize básico
    for col_idx in range(1, len(headers) + 1):
        col_letter = get_column_letter(col_idx)
        max_len = 0
        for cell in ws[col_letter]:
            val = "" if cell.value is None else str(cell.value)
            if len(val) > max_len:
                max_len = len(val)
        ws.column_dimensions[col_letter].width = min(max_len + 2, 60)

    bio = BytesIO()
    wb.save(bio)
    bio.seek(0)

    filename = f"clientes_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    return StreamingResponse(
        bio,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            # opcional, pero ayuda con proxies
            "Cache-Control": "no-store",
        },
    )