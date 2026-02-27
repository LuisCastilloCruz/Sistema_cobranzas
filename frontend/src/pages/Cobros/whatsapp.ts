import { ymdToDMY } from "../../utils/dateFormat";
import type { Account, Vendor } from "./types";
import { fmtMoney, toNumber, vendorFullName } from "./utils";

function normalizePhoneForWa(raw: string) {
    return String(raw ?? "").replace(/\D+/g, "");
}

function resolveVendedorName(row: Account, vendorOptions: Vendor[]) {
    const vendedorObj = (row as any)?.vendedor;
    if (vendedorObj) return vendorFullName(vendedorObj) || "-";

    const vid = Number((row as any)?.vendedor_id);
    if (Number.isFinite(vid) && vid > 0) {
        const v = vendorOptions.find((x) => x.id === vid);
        if (v) return vendorFullName(v) || String(vid);
        return String(vid);
    }

    if ((row as any)?.vendedores) return String((row as any).vendedores);
    return "-";
}

export function buildShareMessage(row: Account, vendorOptions: Vendor[]) {
    const vendedor = resolveVendedorName(row, vendorOptions);
    const cliente = row.nombre_aceptante ?? "-";

    const docRaw = (row as any).nro_letra_factura ?? "-";
    const tipoDoc = String(docRaw).trim().toUpperCase().startsWith("F") ? "FACTURA" : "LETRA";
    const unico = (row as any).nro_unico ?? String(row.id ?? "-");

    const venc = row.vencimiento ? ymdToDMY(String(row.vencimiento).slice(0, 10)) : "-";
    const mon = row.moneda ?? "-";
    const saldo = fmtMoney(row.saldo == null ? toNumber(row.importe) : toNumber(row.saldo));

    const E = {
        warn: "\u{26A0}",
        pin: "\u{1F4CC}",
        person: "\u{1F464}",
        doc: "\u{1F9FE}",
        cal: "\u{1F4C5}",
        money: "\u{1F4B0}",
        check: "\u{2705}",
    };

    return `Hola ${vendedor} ${E.pin}

${E.warn} Cuenta por cobrar proxima a vencer

${E.person} Cliente: ${cliente}
${E.doc} ${tipoDoc}: ${docRaw}
${E.cal} Vence: ${venc}
${E.money} Saldo: ${saldo} ${mon}
${E.check} N° Unico: ${unico}

Gracias.`;
}

export function openWhatsAppShare(row: Account, vendorOptions: Vendor[]) {
    const text = buildShareMessage(row, vendorOptions);
    const phoneRaw = row.vendedor?.telefono ?? "";
    const phone = normalizePhoneForWa(phoneRaw);

    if (!phone) {
        const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        return;
    }

    const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
}