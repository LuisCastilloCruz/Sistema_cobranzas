import type { Metric } from "./types";

export function fmtMoney(n: number) {
    return new Intl.NumberFormat("es-PE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number.isFinite(n) ? n : 0);
}

export function clamp(n: number, a: number, b: number) {
    return Math.max(a, Math.min(b, n));
}

export function metricTitle(m: Metric) {
    if (m === "saldoTotal") return "Saldo total por cobrar";
    if (m === "vencidas") return "Vencidas";
    if (m === "porVencer") return "Por vencer (7 días)";
    if (m === "vencenHoy") return "Vencen hoy";
    return "Recuperado (mes)";
}

// yyyy-mm-dd -> dd/mm/yyyy
export function ymdToDMY(ymd: string) {
    const s = String(ymd ?? "").slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s || "-";
    return `${m[3]}/${m[2]}/${m[1]}`;
}

export function normalizeEmail(raw: string) {
    return String(raw ?? "").trim().toLowerCase();
}

export function normalizePhoneForWa(raw: string) {
    return String(raw ?? "").replace(/\D+/g, "");
}