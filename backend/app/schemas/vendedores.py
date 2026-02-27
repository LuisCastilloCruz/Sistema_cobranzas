#app/schema/vendedores.py
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional

class VendedorBase(BaseModel):
    codigo: Optional[str] = Field(default=None, max_length=50)
    nombres: str = Field(min_length=1, max_length=120)
    apellidos: str = Field(min_length=1, max_length=120)
    telefono: Optional[str] = Field(default=None, max_length=40)
    email: Optional[EmailStr] = None
    activo: bool = True

class VendedorCreate(VendedorBase):
    pass

class VendedorUpdate(BaseModel):
    codigo: Optional[str] = Field(default=None, max_length=50)
    nombres: Optional[str] = Field(default=None, max_length=120)
    apellidos: Optional[str] = Field(default=None, max_length=120)
    telefono: Optional[str] = Field(default=None, max_length=40)
    email: Optional[EmailStr] = None
    activo: Optional[bool] = None

class VendedorOut(VendedorBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    # ISO strings
    created_at: str
    updated_at: str

class PageOut(BaseModel):
    total: int
    page: int
    page_size: int
    data: list[VendedorOut]