#app/services/vendedores.py
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from  app.models.vendedores import Vendedor
from app.schemas.vendedores import VendedorCreate, VendedorUpdate

def list_vendedores(
    db: Session,
    q: str | None,
    page: int,
    page_size: int,
    activo: bool | None,
):
    filters = []
    if activo is not None:
        filters.append(Vendedor.activo == activo)

    if q and q.strip():
        term = f"%{q.strip()}%"
        filters.append(
            or_(
                Vendedor.nombres.ilike(term),
                Vendedor.apellidos.ilike(term),
                Vendedor.codigo.ilike(term),
                Vendedor.email.ilike(term),
                Vendedor.telefono.ilike(term),
            )
        )

    base_stmt = select(Vendedor)
    if filters:
        for f in filters:
            base_stmt = base_stmt.where(f)

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total = db.execute(count_stmt).scalar_one()

    stmt = (
        base_stmt
        .order_by(Vendedor.apellidos.asc(), Vendedor.nombres.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )

    data = db.execute(stmt).scalars().all()
    return total, data

def get_vendedor(db: Session, vendedor_id: int):
    return db.get(Vendedor, vendedor_id)

def create_vendedor(db: Session, payload: VendedorCreate):
    v = Vendedor(**payload.model_dump())
    db.add(v)
    db.commit()
    db.refresh(v)
    return v

def update_vendedor(db: Session, vendedor_id: int, payload: VendedorUpdate):
    v = db.get(Vendedor, vendedor_id)
    if not v:
        return None

    data = payload.model_dump(exclude_unset=True)
    for k, val in data.items():
        setattr(v, k, val)

    db.commit()
    db.refresh(v)
    return v

def delete_vendedor(db: Session, vendedor_id: int):
    v = db.get(Vendedor, vendedor_id)
    if not v:
        return False
    db.delete(v)
    db.commit()
    return True