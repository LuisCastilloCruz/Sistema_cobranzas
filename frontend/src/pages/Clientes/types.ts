export type EmailsJSON =
    | {
        primary?: string | null;
        all?: string[];
    }
    | null
    | undefined;

export type Client = {
    id: number;

    code?: string | null;
    razon_social: string;
    razon_social_norm?: string | null;
    tipo_documento?: string | null;
    ruc?: string | null;
    dni?: string | null;

    direccion?: string | null;
    telefono?: string | null;
    fax?: string | null;
    email_raw?: string | null;
    emails?: EmailsJSON;
    web?: string | null;

    cta_cte?: string | null;
    banco?: string | null;
    banco_desc?: string | null;

    forma_pago?: string | null;
    forma_pago_desc?: string | null;

    vendedor?: string | null;
    vendedor_desc?: string | null;

    giro_negocio?: string | null;
    giro_negocio_desc?: string | null;

    tipo_precio?: string | null;
    tipo_precio_desc?: string | null;

    descuento?: string | null;

    moneda_credito?: string | null;
    moneda_nacional?: string | null;
    moneda_extranjera?: string | null;

    representante?: string | null;

    transportista?: string | null;
    transportista_desc?: string | null;

    zona?: string | null;
    zona_desc?: string | null;

    auto_digemid?: string | null;

    estado?: string | null;
    fecha_estado?: string | null;
    fecha_registro?: string | null;
    fecha_ultima_venta?: string | null;

    distrito?: string | null;
    provincia?: string | null;
    departamento?: string | null;

    created_at?: string | null;
    updated_at?: string | null;
};