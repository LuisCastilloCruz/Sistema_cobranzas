import io
from datetime import datetime
from typing import Any, Dict, Optional

import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from fastapi import Depends

from app.models.client import Client
from app.models.account_receivable import AccountReceivable
from app.core.normalize import normalize_company_name, split_emails, clean_phone

router = APIRouter(prefix="/imports", tags=["imports"])


def _read_excel(file: UploadFile, header_row: int) -> pd.DataFrame:
    try:
        content = file.file.read()
        file.file.seek(0)
        return pd.read_excel(io.BytesIO(content), engine="openpyxl", header=header_row)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo Excel: {e}")


@router.post("/clients")
async def import_clients(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Importa Base clientess.xlsx:
    - header real en fila 5 => header_row=4
    """
    df = _read_excel(file, header_row=4)
    df = df.fillna("")

    inserted = 0
    updated = 0

    for _, row in df.iterrows():
        code = str(row.get("Código", "")).strip() or None
        razon = str(row.get("Razón Social", "")).strip()
        if not razon:
            continue

        razon_norm = normalize_company_name(razon)
        tipo_documento = str(row.get("Tipo Documento", "")).strip() or None
        ruc = str(row.get("RUC", "")).strip() or None
        dni = str(row.get("DNI", "")).strip() or None
        direccion = str(row.get("Dirección", "")).strip() or None
        telefono = clean_phone(row.get("Telefono", ""))

        fax = str(row.get("Fax", "")).strip() or None
        email_raw = str(row.get("E Mail", "")).strip() or None
        emails = split_emails(email_raw)

        web = str(row.get("Web", "")).strip() or None

        cta_cte = str(row.get("Cta.Cte.", "")).strip() or None
        banco = str(row.get("Banco", "")).strip() or None
        banco_desc = str(row.get("Descripción de Banco", "")).strip() or None
        forma_pago = str(row.get("Forma de Pago", "")).strip() or None
        forma_pago_desc = str(row.get("Descripción de Forma de Pago", "")).strip() or None

        vendedor = str(row.get("Vendedor", "")).strip() or None
        vendedor_desc = str(row.get("Descripción de Vendedor", "")).strip() or None

        giro_negocio = str(row.get("Giro de Negocio", "")).strip() or None
        giro_negocio_desc = str(row.get("Descripción de Negocio", "")).strip() or None

        tipo_precio = str(row.get("Tipo de Precio", "")).strip() or None
        tipo_precio_desc = str(row.get("Descripción de Tipo de Precio", "")).strip() or None

        descuento = str(row.get("Descuento", "")).strip() or None

        moneda_credito = str(row.get("Moneda de Crédito", "")).strip() or None
        moneda_nacional = str(row.get("Moneda Nacional", "")).strip() or None
        moneda_extranjera = str(row.get("Moneda Extranjera", "")).strip() or None

        representante = str(row.get("Representante", "")).strip() or None
        transportista = str(row.get("Transportista", "")).strip() or None
        transportista_desc = str(row.get("Descripción de Transportista", "")).strip() or None

        zona = str(row.get("Zona", "")).strip() or None
        zona_desc = str(row.get("Descripción de Zona", "")).strip() or None

        auto_digemid = str(row.get("Auto.Digemid", "")).strip() or None
        estado = str(row.get("Estado", "")).strip() or None

        distrito = str(row.get("Distrito", "")).strip() or None
        provincia = str(row.get("Provincia", "")).strip() or None
        departamento = str(row.get("Departamento", "")).strip() or None

        # criterio “identity” para upsert
        identity = ruc or dni or code or razon_norm

        existing = (
            db.query(Client)
            .filter(Client.razon_social_norm == razon_norm)
            .first()
        )

        if existing:
            # update
            existing.code = code
            existing.razon_social = razon
            existing.razon_social_norm = razon_norm
            existing.tipo_documento = tipo_documento
            existing.ruc = ruc
            existing.dni = dni
            existing.direccion = direccion
            existing.telefono = telefono
            existing.fax = fax
            existing.email_raw = email_raw
            existing.emails = emails
            existing.web = web
            existing.cta_cte = cta_cte
            existing.banco = banco
            existing.banco_desc = banco_desc
            existing.forma_pago = forma_pago
            existing.forma_pago_desc = forma_pago_desc
            existing.vendedor = vendedor
            existing.vendedor_desc = vendedor_desc
            existing.giro_negocio = giro_negocio
            existing.giro_negocio_desc = giro_negocio_desc
            existing.tipo_precio = tipo_precio
            existing.tipo_precio_desc = tipo_precio_desc
            existing.descuento = descuento
            existing.moneda_credito = moneda_credito
            existing.moneda_nacional = moneda_nacional
            existing.moneda_extranjera = moneda_extranjera
            existing.representante = representante
            existing.transportista = transportista
            existing.transportista_desc = transportista_desc
            existing.zona = zona
            existing.zona_desc = zona_desc
            existing.auto_digemid = auto_digemid
            existing.estado = estado
            existing.distrito = distrito
            existing.provincia = provincia
            existing.departamento = departamento
            updated += 1
        else:
            obj = Client(
                code=code,
                razon_social=razon,
                razon_social_norm=razon_norm,
                tipo_documento=tipo_documento,
                ruc=ruc,
                dni=dni,
                direccion=direccion,
                telefono=telefono,
                fax=fax,
                email_raw=email_raw,
                emails=emails,
                web=web,
                cta_cte=cta_cte,
                banco=banco,
                banco_desc=banco_desc,
                forma_pago=forma_pago,
                forma_pago_desc=forma_pago_desc,
                vendedor=vendedor,
                vendedor_desc=vendedor_desc,
                giro_negocio=giro_negocio,
                giro_negocio_desc=giro_negocio_desc,
                tipo_precio=tipo_precio,
                tipo_precio_desc=tipo_precio_desc,
                descuento=descuento,
                moneda_credito=moneda_credito,
                moneda_nacional=moneda_nacional,
                moneda_extranjera=moneda_extranjera,
                representante=representante,
                transportista=transportista,
                transportista_desc=transportista_desc,
                zona=zona,
                zona_desc=zona_desc,
                auto_digemid=auto_digemid,
                estado=estado,
                distrito=distrito,
                provincia=provincia,
                departamento=departamento,
            )
            db.add(obj)
            inserted += 1

    db.commit()
    return {"ok": True, "inserted": inserted, "updated": updated}


@router.post("/receivables")
async def import_receivables(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Importa por cobrar.xlsx:
    - header real en fila 9 => header_row=8
    """
    df = _read_excel(file, header_row=8)

    # Renombra columna rara de vendedores si viene como Unnamed: 11
    if "Unnamed: 11" in df.columns and "Vendedores" not in df.columns:
        df = df.rename(columns={"Unnamed: 11": "Vendedores"})

    df = df.fillna("")

    inserted = 0
    linked = 0

    for _, row in df.iterrows():
        nombre = str(row.get("Nombre Aceptante", "")).strip()
        if not nombre:
            continue

        nombre_norm = normalize_company_name(nombre)

        condicion = str(row.get("Condiciòn", "")).strip() or None
        banco = str(row.get("Banco", "")).strip() or None

        nro_unico = str(row.get("N° Único", "")).strip() or None
        nro_letra = str(row.get("N° Letra/Factura", "")).strip() or None

        # vencimiento puede venir datetime o string
        venc = row.get("Vencimiento", "")
        vencimiento = None
        if isinstance(venc, datetime):
            vencimiento = venc.date()
        else:
            s = str(venc).strip()
            if s:
                # intenta dd/mm/yyyy
                try:
                    vencimiento = pd.to_datetime(s, dayfirst=True, errors="coerce")
                    if pd.notna(vencimiento):
                        vencimiento = vencimiento.date()
                except Exception:
                    vencimiento = None

        moneda = str(row.get("Moneda", "")).strip() or None
        importe = row.get("Importe", "")
        estado = str(row.get("Estado", "")).strip() or None
        obs = str(row.get("Observaciones", "")).strip() or None
        vendedores = str(row.get("Vendedores", "")).strip() or None

        # Match con clientes
        client = db.query(Client).filter(Client.razon_social_norm == nombre_norm).first()
        client_id = client.id if client else None
        if client_id:
            linked += 1

        ar = AccountReceivable(
            client_id=client_id,
            condicion=condicion,
            banco=banco,
            nro_unico=nro_unico,
            nro_letra_factura=nro_letra,
            nombre_aceptante=nombre,
            nombre_aceptante_norm=nombre_norm,
            vencimiento=vencimiento,
            moneda=moneda,
            importe=importe if importe != "" else None,
            estado=estado,
            observaciones=obs,
            vendedores=vendedores,
        )
        db.add(ar)
        inserted += 1

    db.commit()
    return {"ok": True, "inserted": inserted, "linked": linked}