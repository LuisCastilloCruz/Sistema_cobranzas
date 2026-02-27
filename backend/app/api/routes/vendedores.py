# app/api/routes/vendedores.py
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.core.deps import get_db
from app.models.vendedores import Vendedor

router = APIRouter(prefix="/vendedores", tags=["vendedores"])


@router.get("/")
def list_vendedores(db: Session = Depends(get_db)):
    rows = (
        db.query(Vendedor)
        .filter(Vendedor.activo == True)  # noqa: E712
        .order_by(Vendedor.nombres.asc(), Vendedor.apellidos.asc())
        .all()
    )
    return [
        {
            "id": v.id,
            "codigo": v.codigo,
            "nombres": v.nombres,
            "apellidos": v.apellidos,
            "telefono": v.telefono,
            "email": v.email,
            "activo": v.activo,
        }
        for v in rows
    ]


# ✅ /search antes de /{id} (igual que clients) para evitar 422
@router.get("/search")
def search_vendedores(
    q: str = Query("", min_length=0),
    limit: int = Query(20, ge=1, le=50),
    activo: str | None = Query(None),  # "true"/"false" opcional
    db: Session = Depends(get_db),
):
    q = (q or "").strip()
    if len(q) < 2:
        return {"items": []}

    qry = db.query(Vendedor)

    if activo is not None:
        if activo.lower() == "true":
            qry = qry.filter(Vendedor.activo.is_(True))
        elif activo.lower() == "false":
            qry = qry.filter(Vendedor.activo.is_(False))

    term = f"%{q}%"
    items = (
        qry.filter(
            or_(
                Vendedor.codigo.ilike(term),
                Vendedor.nombres.ilike(term),
                Vendedor.apellidos.ilike(term),
                Vendedor.email.ilike(term),
                Vendedor.telefono.ilike(term),
            )
        )
        .order_by(Vendedor.id.desc())
        .limit(limit)
        .all()
    )

    return {
        "items": [
            {
                "id": v.id,
                "codigo": v.codigo or "",
                "nombre": f"{v.nombres or ''} {v.apellidos or ''}".strip(),
            }
            for v in items
        ]
    }


@router.get("/{vendedor_id}")
def get_vendedor(vendedor_id: int, db: Session = Depends(get_db)):
    obj = db.query(Vendedor).filter(Vendedor.id == vendedor_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Vendedor no existe")
    return obj


@router.post("/")
def create_vendedor(payload: dict, db: Session = Depends(get_db)):
    nombres = (payload.get("nombres") or "").strip()
    apellidos = (payload.get("apellidos") or "").strip()

    if not nombres:
        raise HTTPException(status_code=400, detail="nombres es requerido")
    if not apellidos:
        raise HTTPException(status_code=400, detail="apellidos es requerido")

    codigo = (payload.get("codigo") or "").strip() or None
    telefono = (payload.get("telefono") or "").strip() or None
    email = (payload.get("email") or "").strip() or None

    # ✅ importante: si viene email "" lo volvemos None para no romper validaciones/unique
    if email == "":
        email = None

    # si tu tabla tiene unique en codigo/email, prevenimos error feo:
    if codigo:
        exists = db.query(Vendedor).filter(Vendedor.codigo == codigo).first()
        if exists:
            raise HTTPException(status_code=400, detail="codigo ya existe")

    if email:
        exists = db.query(Vendedor).filter(Vendedor.email == email).first()
        if exists:
            raise HTTPException(status_code=400, detail="email ya existe")

    obj = Vendedor(
        codigo=codigo,
        nombres=nombres,
        apellidos=apellidos,
        telefono=telefono,
        email=email,
        activo=bool(payload.get("activo", True)),
    )

    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/{vendedor_id}")
def update_vendedor(vendedor_id: int, payload: dict, db: Session = Depends(get_db)):
    obj = db.query(Vendedor).filter(Vendedor.id == vendedor_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Vendedor no existe")

    if "codigo" in payload:
        codigo = (payload.get("codigo") or "").strip() or None
        if codigo:
            exists = (
                db.query(Vendedor)
                .filter(Vendedor.codigo == codigo, Vendedor.id != vendedor_id)
                .first()
            )
            if exists:
                raise HTTPException(status_code=400, detail="codigo ya existe")
        obj.codigo = codigo

    if "nombres" in payload:
        nombres = (payload.get("nombres") or "").strip()
        if not nombres:
            raise HTTPException(status_code=400, detail="nombres es requerido")
        obj.nombres = nombres

    if "apellidos" in payload:
        apellidos = (payload.get("apellidos") or "").strip()
        if not apellidos:
            raise HTTPException(status_code=400, detail="apellidos es requerido")
        obj.apellidos = apellidos

    if "telefono" in payload:
        obj.telefono = (payload.get("telefono") or "").strip() or None

    if "email" in payload:
        email = (payload.get("email") or "").strip() or None
        if email:
            exists = (
                db.query(Vendedor)
                .filter(Vendedor.email == email, Vendedor.id != vendedor_id)
                .first()
            )
            if exists:
                raise HTTPException(status_code=400, detail="email ya existe")
        obj.email = email

    if "activo" in payload:
        obj.activo = bool(payload.get("activo"))

    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/{vendedor_id}")
def delete_vendedor(vendedor_id: int, db: Session = Depends(get_db)):
    obj = db.query(Vendedor).filter(Vendedor.id == vendedor_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Vendedor no existe")

    db.delete(obj)
    db.commit()
    return {"ok": True}