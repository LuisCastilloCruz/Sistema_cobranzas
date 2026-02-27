export type AccountStatus = "Vigente" | "Vencido" | "Pagado" | "Anulado" | string;

export interface Vendor {
    id: number;
    codigo?: string | null;
    nombres: string;
    apellidos: string;
    telefono?: string | null;
    email?: string | null;
    activo?: boolean;
}

export interface Account {
    id: number;
    client_id?: number | string | null;
    client_ruc?: string;
    condicion?: string;
    banco?: string;
    nro_unico?: string;
    nro_letra_factura?: string;
    nombre_aceptante: string;
    vencimiento?: string;
    moneda?: string;
    importe?: number | string;
    saldo?: number | string;
    estado?: AccountStatus;
    observaciones?: string;

    vendedores?: string;

    vendedor_id?: number | null;
    vendedor?: Vendor | null;
}

export type PreviewRow = { __idx: number;[k: string]: any };

export type ClientOption = { id: number; ruc: string; nombre: string };