from typing import Optional
from pydantic import BaseModel

class ClientBase(BaseModel):
    code: Optional[str] = None
    razon_social: str
    razon_social_norm: Optional[str] = None
    tipo_documento: Optional[str] = None
    ruc: Optional[str] = None
    dni: Optional[str] = None
    direccion: Optional[str] = None
    telefono: Optional[str] = None
    fax: Optional[str] = None
    email_raw: Optional[str] = None
    web: Optional[str] = None

    cta_cte: Optional[str] = None
    banco: Optional[str] = None
    banco_desc: Optional[str] = None
    forma_pago: Optional[str] = None
    forma_pago_desc: Optional[str] = None
    vendedor: Optional[str] = None
    vendedor_desc: Optional[str] = None
    giro_negocio: Optional[str] = None
    giro_negocio_desc: Optional[str] = None
    tipo_precio: Optional[str] = None
    tipo_precio_desc: Optional[str] = None
    descuento: Optional[str] = None
    moneda_credito: Optional[str] = None
    moneda_nacional: Optional[str] = None
    moneda_extranjera: Optional[str] = None
    representante: Optional[str] = None
    transportista: Optional[str] = None
    transportista_desc: Optional[str] = None
    zona: Optional[str] = None
    zona_desc: Optional[str] = None
    auto_digemid: Optional[str] = None

    estado: Optional[str] = None
    fecha_estado: Optional[str] = None
    fecha_registro: Optional[str] = None
    fecha_ultima_venta: Optional[str] = None

    distrito: Optional[str] = None
    provincia: Optional[str] = None
    departamento: Optional[str] = None

class ClientCreate(ClientBase):
    pass

class ClientUpdate(BaseModel):
    # todo opcional para update
    code: Optional[str] = None
    razon_social: Optional[str] = None
    razon_social_norm: Optional[str] = None
    tipo_documento: Optional[str] = None
    ruc: Optional[str] = None
    dni: Optional[str] = None
    direccion: Optional[str] = None
    telefono: Optional[str] = None
    fax: Optional[str] = None
    email_raw: Optional[str] = None
    web: Optional[str] = None

    cta_cte: Optional[str] = None
    banco: Optional[str] = None
    banco_desc: Optional[str] = None
    forma_pago: Optional[str] = None
    forma_pago_desc: Optional[str] = None
    vendedor: Optional[str] = None
    vendedor_desc: Optional[str] = None
    giro_negocio: Optional[str] = None
    giro_negocio_desc: Optional[str] = None
    tipo_precio: Optional[str] = None
    tipo_precio_desc: Optional[str] = None
    descuento: Optional[str] = None
    moneda_credito: Optional[str] = None
    moneda_nacional: Optional[str] = None
    moneda_extranjera: Optional[str] = None
    representante: Optional[str] = None
    transportista: Optional[str] = None
    transportista_desc: Optional[str] = None
    zona: Optional[str] = None
    zona_desc: Optional[str] = None
    auto_digemid: Optional[str] = None

    estado: Optional[str] = None
    fecha_estado: Optional[str] = None
    fecha_registro: Optional[str] = None
    fecha_ultima_venta: Optional[str] = None

    distrito: Optional[str] = None
    provincia: Optional[str] = None
    departamento: Optional[str] = None