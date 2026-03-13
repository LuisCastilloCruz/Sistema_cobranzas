from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.accounts_receivable import AccountReceivableCreate
from app.crud.accounts_receivable import (
    list_accounts_receivable,
    create_account_receivable,
    import_accounts_receivable_excel,
    update_account_receivable,
    purge_all_accounts_receivable,
    get_client_statement_preview,
    get_client_statement_send_status,
    send_client_statement_email,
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


@router.put("/{ar_id}")
def update_ar(ar_id: int, payload: dict, db: Session = Depends(get_db)):
    try:
        return update_account_receivable(db, ar_id, payload)
    except ValueError:
        raise HTTPException(status_code=404, detail="Cuenta por cobrar no existe")


@router.delete("/purge-all")
def purge_all_ar(db: Session = Depends(get_db)):
    try:
        return purge_all_accounts_receivable(db)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error eliminando registros: {str(e)}")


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


@router.get("/statement-preview")
def statement_preview(
    client_id: int = Query(...),
    db: Session = Depends(get_db),
):
    try:
        return get_client_statement_preview(db, client_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/statement-status")
def statement_status(
    client_id: int = Query(...),
    db: Session = Depends(get_db),
):
    try:
        return get_client_statement_send_status(db, client_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error obteniendo estado de envío: {str(e)}")


@router.post("/send-statement")
def send_statement(
    payload: dict,
    db: Session = Depends(get_db),
):
    client_id = payload.get("client_id")
    force = bool(payload.get("force", False))

    if not client_id:
        raise HTTPException(status_code=400, detail="client_id es requerido")

    try:
        return send_client_statement_email(db, int(client_id), force=force)
    except ValueError as e:
        detail = str(e)
        if "ya fue enviado este mes" in detail.lower():
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error enviando estado de cuenta: {str(e)}")