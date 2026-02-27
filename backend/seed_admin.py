# backend/seed_admin.py

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.user import User
from app.core.security import hash_password


def main():
    db: Session = SessionLocal()

    try:
        email = "fcabello@otarvasq.com"
        password = "otv"

        exists = db.query(User).filter(User.email == email).first()
        if exists:
            print("⚠️ Admin ya existe")
            return

        user = User(
            email=email,
            hashed_password=hash_password(password),
            role="ADMIN",
        )

        db.add(user)
        db.commit()

        print("✅ Admin creado:")
        print("Email:", email)
        print("Password:", password)

    finally:
        db.close()


if __name__ == "__main__":
    main()