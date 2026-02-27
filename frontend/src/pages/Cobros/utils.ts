import type { Account, Vendor } from "./types";

export const STATUS_OPTIONS = ["", "Vigente", "Vencido", "Pagado", "Anulado"] as const;
export const CURRENCY_OPTIONS = ["", "Soles", "Dólares", "USD", "PEN", "PEN - SOLES", "USD - DOLARES"];

export const SOON_DAYS = 7;

// -----------------------
// Numbers / Money
// -----------------------
export function toNumber(v: any) {
    if (typeof v === "string") {
        const cleaned = v.replace(/\s+/g, "").replace(/,/g, "");
        const n = Number(cleaned);
        return Number.isFinite(n) ? n : 0;
    }
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

export function fmtMoney(n: number) {
    if (!Number.isFinite(n)) return "-";
    return new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

// -----------------------
// Status auto
// -----------------------
export function normLower(v: any) {
    return String(v ?? "").trim().toLowerCase();
}

export function parseYMDLocal(ymd: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? "").slice(0, 10));
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(y, mo, d, 0, 0, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
}

export function startOfTodayLocal(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export function computeDisplayStatus(row: Account): { label: string; color: "success" | "warning" | "error" | "info" | "default" } {
    const raw = normLower(row?.estado);

    if (raw === "pagado") return { label: "Pagado", color: "info" };
    if (raw === "anulado") return { label: "Anulado", color: "default" };

    const dueStr = String(row?.vencimiento ?? "").slice(0, 10);
    const due = parseYMDLocal(dueStr);
    if (!due) {
        const label = (row?.estado ?? "").toString().trim() || "-";
        return { label, color: "default" };
    }

    const today = startOfTodayLocal();
    const diffDays = Math.floor((due.getTime() - today.getTime()) / 86400000);

    if (diffDays <= 0) return { label: "Vencido", color: "error" };
    if (diffDays <= SOON_DAYS) return { label: "Próximo a vencer", color: "warning" };
    return { label: "Vigente", color: "success" };
}

// -----------------------
// Vendors
// -----------------------
export function vendorFullName(v?: Vendor | null) {
    if (!v) return "";
    return String(v.nombres ?? "").trim();
}

export function vendorLabel(v?: Vendor | null) {
    if (!v) return "";
    const name = vendorFullName(v);
    const code = (v.codigo ?? "").trim();
    const phone = (v.telefono ?? "").trim();
    return `${code ? `${code} — ` : ""}${name}${phone ? ` — ${phone}` : ""}`.trim();
}

// -----------------------
// Client option label (✅ faltaba esto)
// -----------------------
export function normStr(v: any) {
    return String(v ?? "").trim();
}

/**
 * Para Autocomplete de clientes: "RUC — Nombre"
 * (CreateDialog/EditDialog lo importan como optionLabel)
 */
export function optionLabel(o: { ruc?: string; nombre?: string } | null | undefined) {
    const r = normStr(o?.ruc);
    const n = normStr(o?.nombre);
    if (!r && !n) return "";
    return `${r} — ${n}`.trim();
}

// -----------------------
// Excel headers
// -----------------------
export function normalizeHeader(s: any) {
    return String(s ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .replace(/\s+/g, " ");
}

export function findStartCol(headerRow: any[]) {
    for (let i = 0; i < headerRow.length; i++) {
        const v = String(headerRow[i] ?? "").trim();
        if (v) return i;
    }
    return 0;
}

export function detectHeaderRow(matrix: any[][]) {
    const maxScan = Math.min(40, matrix.length);
    const keys = ["vendedor", "vendedores", "vencimiento", "importe", "aceptante", "cliente", "moneda", "estado"];
    let best = { idx: 11, score: -1 };

    for (let i = 0; i < maxScan; i++) {
        const row = matrix[i] || [];
        const norm = row.map((c) => normalizeHeader(c)).filter((x) => x);
        if (norm.length < 3) continue;

        let score = 0;
        for (const kw of keys) if (norm.some((x) => x.includes(kw))) score++;
        if (score > best.score) best = { idx: i, score };
    }

    return best.score <= 0 ? 11 : best.idx;
}

// -----------------------
// Fecha normalizada (Excel / API)
// -----------------------
export function excelSerialToISO(n: number) {
    const ms = Math.round((n - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
}

export function toISODate(v: any): string {
    if (v == null) return "";

    if (typeof v === "number" && Number.isFinite(v)) {
        if (v > 30000) return excelSerialToISO(v);
        if (v > 1e11) return new Date(v).toISOString().slice(0, 10);
        return "";
    }

    const s = String(v).trim();
    if (!s) return "";

    const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m1) return `${m1[1]}-${m1[2]}-${m1[3]}`;

    const m2 = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (m2) return `${m2[3]}-${m2[2]}-${m2[1]}`;

    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);

    return "";
}

// -----------------------
// Bancos
// -----------------------
const BANK_COLORS: Record<string, string> = {
    scotiabank: "#aad18e",
    bcp: "#fce4d7",
    bbva: "#9ac1e6",
    bif: "#00b0f0",
};

export function normalizeBankName(v: any) {
    return String(v ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "");
}

export function getBankColor(bankRaw: any) {
    const b = normalizeBankName(bankRaw);
    if (b.includes("scotiabank")) return BANK_COLORS.scotiabank;
    if (b === "bcp" || b.includes("credito") || b.includes("banco de credito")) return BANK_COLORS.bcp;
    if (b.includes("bbva") || b.includes("continental")) return BANK_COLORS.bbva;
    if (b.includes("bif")) return BANK_COLORS.bif;
    return "";
}