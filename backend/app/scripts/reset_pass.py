from app.db.session import SessionLocal
from app.models.user import User
from app.core.security import hash_password

EMAIL = "fcabello@otarvasq.com"
NEW_PASSWORD = "otv"

db = SessionLocal()
try:
    user = db.query(User).filter(User.email == EMAIL).first()
    if not user:
        print("No existe el usuario")
    else:
        user.hashed_password = hash_password(NEW_PASSWORD)
        db.commit()
        print("OK. Password reseteado para", EMAIL)
finally:
    db.close()