import { http } from "../../api/http";

export { http };

export const CLIENT_SEARCH_URL = "/clients/search";

export async function fetchClients(q: string) {
    const query = q.trim();
    if (query.length < 2) return [];
    const res = await http.get(CLIENT_SEARCH_URL, { params: { q: query } });
    const arr = Array.isArray(res.data) ? res.data : res.data?.items ?? [];
    return (arr as any[])
        .map((x) => ({
            id: Number(x.id),
            ruc: String(x.ruc ?? "").trim(),
            nombre: String(x.razon_social ?? x.nombre ?? "").trim(),
        }))
        .filter((x) => Number.isFinite(x.id) && x.id > 0 && (x.ruc || x.nombre));
}

export async function fetchVendors() {
    const res = await http.get("/vendedores");
    const arr = Array.isArray(res.data) ? res.data : res.data?.items ?? [];
    return arr as any[];
}

export async function fetchAccounts(filters: any) {
    const res = await http.get("/accounts-receivable", { params: filters });
    const arr = Array.isArray(res.data) ? res.data : res.data?.items ?? [];
    return arr as any[];
}