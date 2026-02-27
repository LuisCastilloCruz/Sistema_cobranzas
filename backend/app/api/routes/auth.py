from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import verify_password, create_access_token
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    email = data.email.strip().lower()
    password = data.password

    user = db.query(User).filter(User.email == email).first()

    print("=== LOGIN DEBUG ===")
    print("email_in:", repr(data.email), "-> normalized:", repr(email))
    print("user_found:", bool(user))
    if user:
        print("db_email:", repr(user.email))
        print("hash_prefix:", user.hashed_password.split("$", 1)[0])
        ok = verify_password(password, user.hashed_password)
        print("password_ok:", ok)
    print("===================")

    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Credenciales inválidas")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Usuario inactivo")

    token = create_access_token(sub=str(user.id), role=user.role)
    return {"access_token": token, "token_type": "bearer", "role": user.role}