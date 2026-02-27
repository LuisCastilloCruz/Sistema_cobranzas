import { http } from "../../api/http";

export async function apiGet<T>(path: string): Promise<T> {
    const res = await http.get(path);
    return res.data as T;
}

export { http };