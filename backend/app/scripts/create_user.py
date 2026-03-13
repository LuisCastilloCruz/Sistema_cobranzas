from app.db.session import SessionLocal
from app.models.user import User
from app.core.security import hash_password

db = SessionLocal()

try:
    user = User(
        email="fcabello@otarvasq.com",
        hashed_password=hash_password("otv"),
        role="admin",
        is_active=True,
    )

    db.add(user)
    db.commit()

    print("Usuario creado:", user.email)

finally:
    db.close()