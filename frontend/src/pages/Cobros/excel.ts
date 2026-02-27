import * as XLSX from "xlsx";
import type { Account, PreviewRow } from "./types";
import { detectHeaderRow, findStartCol, normalizeHeader, toNumber } from "./utils";
import { ymdToDMY } from "../../utils/dateFormat";
import { computeDisplayStatus } from "./utils";

export async function buildPreviewExcel(file: File, hdrRowIndex: number) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const wsName = wb.SheetNames[0];
    const ws = wb.Sheets[wsName];

    const matrix: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }) as any[][];
    if (!matrix.length) throw new Error("El Excel está vacío.");

    const finalHeaderRow = hdrRowIndex < 0 ? detectHeaderRow(matrix) : hdrRowIndex;
    const header = matrix[finalHeaderRow] || [];
    if (!header.length) throw new Error(`No pude leer headers en la fila index ${finalHeaderRow}.`);

    const sc = findStartCol(header);

    const headerSlice = header.slice(sc);
    const cols = headerSlice.map((h) => String(h ?? "").trim());

    const normalized = cols.map((c) => ({ c, n: normalizeHeader(c) }));
    const guess =
        normalized.find((x) => x.n === "vendedores") ||
        normalized.find((x) => x.n === "vendedor") ||
        normalized.find((x) => x.n.includes("vendedor"));

    const dataRows = matrix
        .slice(finalHeaderRow + 1)
        .map((r) => (r || []).slice(sc))
        .filter((r) => r && r.some((x) => x != null && String(x).trim() !== ""));

    const preview = dataRows.slice(0, 25).map((r, i) => {
        const obj: PreviewRow = { __idx: i + 1 };
        cols.forEach((c, idx) => (obj[c] = r[idx]));
        return obj;
    });

    return {
        headerRow: finalHeaderRow,
        startCol: sc,
        previewCols: cols,
        previewRows: preview,
        vendorColumnGuess: guess?.c ?? "",
    };
}

export function exportAccountsExcel(rows: Account[]) {
    const data = rows.map((r) => ({
        ID: r.id ?? "",
        RUC: (r.client_ruc ?? "") || (r.client_id ?? ""),
        CLIENTE: r.nombre_aceptante ?? "",
        BANCO: r.banco ?? "",
        CONDICION: r.condicion ?? "",
        NRO_UNICO: r.nro_unico ?? "",
        LETRA_FACTURA: r.nro_letra_factura ?? "",
        VENCIMIENTO: r.vencimiento ? ymdToDMY(r.vencimiento) : "",
        MONEDA: r.moneda ?? "",
        IMPORTE: toNumber(r.importe),
        SALDO: r.saldo == null ? toNumber(r.importe) : toNumber(r.saldo),
        ESTADO: computeDisplayStatus(r).label,
        VENDEDOR: r.vendedores ?? "",
        OBSERVACIONES: r.observaciones ?? "",
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const headers = Object.keys(data[0] ?? {});
    ws["!cols"] = headers.map((h) => ({ wch: Math.max(12, h.length + 2) }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CuentasPorCobrar");

    const stamp = new Date();
    const y = stamp.getFullYear();
    const m = String(stamp.getMonth() + 1).padStart(2, "0");
    const d = String(stamp.getDate()).padStart(2, "0");

    XLSX.writeFile(wb, `cuentas_por_cobrar_${y}-${m}-${d}.xlsx`);
}