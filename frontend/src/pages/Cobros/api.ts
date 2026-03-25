import { http } from "../../api/http";

export { http };

export const CLIENT_SEARCH_URL = "/clients/search";

export async function fetchClients(q: string = "") {
    const query = String(q ?? "").trim();

    const res = await http.get(CLIENT_SEARCH_URL, {
        params: query ? { q: query, limit: 500 } : { limit: 500 },
    });

    console.log("[fetchClients] raw response =", res.data);

    const arr = Array.isArray(res.data)
        ? res.data
        : res.data?.items ??
          res.data?.data ??
          res.data?.clients ??
          res.data?.results ??
          [];

    console.log("[fetchClients] extracted arr =", arr);

    const mapped = (arr as any[])
        .map((x) => ({
            id: Number(x.id),
            ruc: String(x.ruc ?? "").trim(),
            nombre: String(x.razon_social ?? x.nombre ?? "").trim(),
            email: x.email ?? x.email_primary ?? x.correo ?? null,
            phone: x.phone ?? x.telefono ?? x.whatsapp ?? x.celular ?? null,
            summary: {
                pagado: Number(x.summary?.pagado ?? x.pagado ?? 0),
                vencido: Number(x.summary?.vencido ?? x.vencido ?? 0),
                por_vencer: Number(x.summary?.por_vencer ?? x.por_vencer ?? 0),
                vigente: Number(x.summary?.vigente ?? x.vigente ?? 0),
                anulado: Number(x.summary?.anulado ?? x.anulado ?? 0),
                total_saldo: Number(x.summary?.total_saldo ?? x.total_saldo ?? 0),
                count: Number(x.summary?.count ?? x.count ?? 0),
            },
        }))
        .filter((x) => Number.isFinite(x.id) && x.id > 0 && (x.ruc || x.nombre));

    console.log("[fetchClients] mapped =", mapped);

    return mapped;
}

export async function fetchVendors() {
    const res = await http.get("/vendedores");

    console.log("[fetchVendors] raw response =", res.data);

    const arr = Array.isArray(res.data)
        ? res.data
        : res.data?.items ??
          res.data?.data ??
          res.data?.vendors ??
          res.data?.results ??
          [];

    console.log("[fetchVendors] extracted arr =", arr);

    return arr as any[];
}

export async function fetchAccounts(filters: any) {
    const res = await http.get("/accounts-receivable", { params: filters });

    console.log("[fetchAccounts] raw response =", res.data);

    const arr = Array.isArray(res.data)
        ? res.data
        : res.data?.items ??
          res.data?.data ??
          res.data?.accounts ??
          res.data?.results ??
          [];

    console.log("[fetchAccounts] extracted arr =", arr);

    return arr as any[];
}

export async function deleteAllAccounts() {
    const { data } = await http.delete("/accounts-receivable/purge-all");
    console.log("[deleteAllAccounts] response =", data);
    return data;
}

export async function getStatementPreview(clientId: number) {
    const { data } = await http.get("/accounts-receivable/statement-preview", {
        params: { client_id: clientId },
    });
    console.log("[getStatementPreview] response =", data);
    return data;
}

export async function sendStatementEmail(clientId: number, force: boolean = false) {
    const { data } = await http.post("/accounts-receivable/send-statement", {
        client_id: clientId,
        force,
    });
    console.log("[sendStatementEmail] response =", data);
    return data;
}