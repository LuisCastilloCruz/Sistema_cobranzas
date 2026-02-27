# backend/app/api/routes/accounts_receivable.py
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.accounts_receivable import AccountReceivableCreate
from app.crud.accounts_receivable import (
    list_accounts_receivable,
    create_account_receivable,
    import_accounts_receivable_excel,
    update_account_receivable,  # ✅ IMPORTANTE
)

router = APIRouter(prefix="/accounts-receivable", tags=["Accounts Receivable"])


@router.get("/")
def list_ar(
    q: str = "",
    status: str = "",
    bank: str = "",
    currency: str = "",
    seller: str = "",
    dueFrom: str = "",
    dueTo: str = "",
    minAmount: str = "",
    maxAmount: str = "",
    db: Session = Depends(get_db),
):
    items = list_accounts_receivable(
        db,
        q=q,
        status=status,
        bank=bank,
        currency=currency,
        seller=seller,
        due_from=dueFrom,
        due_to=dueTo,
        min_amount=minAmount,
        max_amount=maxAmount,
    )
    return {"items": items}


@router.post("/")
def create_ar(payload: AccountReceivableCreate, db: Session = Depends(get_db)):
    return create_account_receivable(db, payload)


# ✅ UPDATE (esto te quitaba el 404)
@router.put("/{ar_id}")
def update_ar(ar_id: int, payload: dict, db: Session = Depends(get_db)):
    try:
        return update_account_receivable(db, ar_id, payload)
    except ValueError:
        raise HTTPException(status_code=404, detail="Cuenta por cobrar no existe")


@router.post("/import-excel")
async def import_excel(
    file: UploadFile = File(...),
    header_row: int = Form(11),
    vendor_column: str = Form(""),
    db: Session = Depends(get_db),
):
    return await import_accounts_receivable_excel(
        db=db,
        file=file,
        header_row=header_row,
        vendor_column=vendor_column,
    )