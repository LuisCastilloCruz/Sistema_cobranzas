export type Range = "week" | "month";

export type Metric =
    | "saldoTotal"
    | "vencidas"
    | "porVencer"
    | "vencenHoy"
    | "recuperadoMes";

export type DashboardSummary = {
    range: Range;
    kpis: {
        saldoTotal: number;
        vencidasMonto: number;
        vencidasCount: number;
        porVencerMonto: number;
        porVencerCount: number;
        vencenHoyMonto: number;
        vencenHoyCount: number;
        recuperadoMes: number;
    };
    alerts: { severity: "error" | "warning" | "info"; text: string }[];
    cashflow: { d: string; monto: number; vencido: number }[];
    estadoPie: { name: string; value: number }[];
    vendedores: { vendedor: string; total: number; vencido: number }[];
    topVencidas: {
        id: number;
        cliente: string;
        banco?: string | null;
        venc?: string | null;
        saldo: number;
        vendedor?: string | null;
    }[];
    topPorVencer: {
        id: number;
        cliente: string;
        banco?: string | null;
        venc?: string | null;
        saldo: number;
        vendedor?: string | null;
    }[];
};

export type DrillItem = {
    id: number;
    cliente: string;
    documento: string;
    banco?: string | null;
    venc?: string | null;
    importe?: number;
    saldo?: number;
    estado?: string | null;
    updated_at?: string | null;
    vendedor?: string | null;

    vendedor_telefono?: string | null;
    cliente_email?: string | null;
};

export type DrilldownResponse = {
    metric: Metric;
    total: number;
    count: number;
    items: DrillItem[];
};

export type BanksMetric = "ingresos" | "saldo";
export type BanksScope = "all" | "month";

export type BankRankItem = {
    banco: string;
    monto: number;
    docs: number;
};

export type BanksRankingResponse = {
    metric: BanksMetric;
    scope: BanksScope;
    items: BankRankItem[];
};