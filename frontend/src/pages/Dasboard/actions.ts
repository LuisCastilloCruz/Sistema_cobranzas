import type { DrillItem } from "./types";
import { fmtMoney, normalizePhoneForWa, ymdToDMY } from "./utils";
import { http } from "./api";

export function buildShareMessageFromDrill(it: DrillItem) {
    const vendedor = (it.vendedor ?? "-").trim() || "-";
    const cliente = it.cliente ?? "-";
    const docRaw = `#${it.id}`;
    const tipoDoc = "DOC";
    const unico = String(it.id ?? "-");
    const venc = it.venc ? ymdToDMY(String(it.venc).slice(0, 10)) : "-";

    const saldoNum =
        typeof it.saldo === "number"
            ? it.saldo
            : typeof it.importe === "number"
                ? it.importe
                : 0;

    const saldo = fmtMoney(Number(saldoNum) || 0);
    const mon = "PEN";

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

${E.warn} Cuenta que vence el dia de hoy

${E.person} Cliente: ${cliente}
${E.doc} ${tipoDoc}: ${docRaw}
${E.cal} Vence: ${venc}
${E.money} Saldo: ${saldo} ${mon}
${E.check} N° Unico: ${unico}

Gracias.`;
}

export function openWhatsAppShareFromDrill(it: DrillItem) {
    const text = buildShareMessageFromDrill(it);
    const phoneRaw = (it.vendedor_telefono ?? "").trim();
    const phone = normalizePhoneForWa(phoneRaw);

    if (!phone) {
        const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        return;
    }

    const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
}

export function buildEmailFromDrill(it: DrillItem) {
    const cliente = (it.cliente ?? "-").trim() || "-";
    const docRaw = `#${it.id}`;
    const venc = it.venc ? ymdToDMY(String(it.venc).slice(0, 10)) : "-";

    const saldoNum =
        typeof it.saldo === "number"
            ? it.saldo
            : typeof it.importe === "number"
                ? it.importe
                : 0;

    const saldo = fmtMoney(Number(saldoNum) || 0);

    const subject = `Recordatorio: Doc ${docRaw} vence ${venc} - ${cliente}`;
    const body = `Hola ${cliente},

Tu documento ${docRaw} Vence el dia de hoy.
Favor de no olvidar de pagarlo.
Si usted ya realizó el pago favor de ignorar este correo... .

Saldo: S/ ${saldo}

Gracias.`;

    return { subject, body };
}

export async function sendEmailFromDrill(it: DrillItem) {
    const to = String(it.cliente_email ?? "").trim();
    if (!to) throw new Error("Cliente sin correo");

    const { subject, body } = buildEmailFromDrill(it);

    await http.post("/dashboard/send-email", {
        to,
        subject,
        body_text: body,
    });
}