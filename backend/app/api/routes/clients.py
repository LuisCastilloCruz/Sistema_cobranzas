# app/api/routes/clients.py
from fastapi import Query
from sqlalchemy import or_
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_db
from app.models.client import Client
from app.core.normalize import normalize_company_name, split_emails, clean_phone

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("/")
def list_clients(db: Session = Depends(get_db)):
    return db.query(Client).order_by(Client.id.desc()).limit(5000).all()


# ✅ IMPORTANTE: /search ANTES de /{client_id} para que no haya 422
@router.get("/search")
def search_clients(
    q: str = Query("", min_length=0),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    q = (q or "").strip()
    if len(q) < 2:
        return {"items": []}

    if q.isdigit():
        items = (
            db.query(Client)
            .filter(or_(Client.ruc.ilike(f"%{q}%"), Client.dni.ilike(f"%{q}%")))
            .order_by(Client.id.desc())
            .limit(limit)
            .all()
        )
    else:
        q_norm = normalize_company_name(q)
        items = (
            db.query(Client)
            .filter(
                or_(
                    Client.razon_social_norm.ilike(f"%{q_norm}%"),
                    Client.razon_social.ilike(f"%{q}%"),
                    Client.ruc.ilike(f"%{q}%"),
                )
            )
            .order_by(Client.id.desc())
            .limit(limit)
            .all()
        )

    return {
        "items": [
            {
                "id": c.id,
                "ruc": c.ruc or "",
                "razon_social": c.razon_social or "",
                "email_primary": c.primary_email or "",
            }
            for c in items
        ]
    }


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