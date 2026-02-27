import { http } from "../../api/http";
import type { Client } from "./types";

export async function fetchClients(): Promise<Client[]> {
    const res = await http.get("/clients");
    return res.data;
}

export async function createClient(payload: Partial<Client>) {
    const res = await http.post("/clients", payload);
    return res.data;
}

export async function updateClient(args: { id: number; payload: Partial<Client> }) {
    const res = await http.put(`/clients/${args.id}`, args.payload);
    return res.data;
}

export async function importClientsExcel(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await http.post("/imports/clients", fd);
    return res.data;
}

export async function exportClientsExcel(): Promise<Blob> {
    const res = await http.get("/exports/clients", { responseType: "blob" });
    return res.data as Blob;
}