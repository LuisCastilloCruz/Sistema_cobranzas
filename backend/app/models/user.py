from sqlalchemy import Column, String, Boolean
from app.db.base import Base
import uuid

def _uuid():
    return str(uuid.uuid4())

class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=_uuid)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="ADMIN", nullable=False)
    is_active = Column(Boolean, default=True)