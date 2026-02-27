// src/api/http.ts
import axios from "axios";

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

// ---------- REQUEST LOG ----------
http.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    const url = `${config.baseURL ?? ""}${config.url ?? ""}`;

    console.log(
      "%c[HTTP ->]",
      "color:#00bcd3;font-weight:800",
      {
        method: (config.method || "GET").toUpperCase(),
        url,
        params: config.params,
        data: config.data,
        hasToken: !!token,
      }
    );

    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => {
    console.log("%c[HTTP REQ ERROR]", "color:#ff5252;font-weight:800", error);
    return Promise.reject(error);
  }
);

// ---------- RESPONSE LOG ----------
http.interceptors.response.use(
  (res) => {
    console.log(
      "%c[HTTP <-]",
      "color:#4caf50;font-weight:800",
      {
        status: res.status,
        url: res.config?.url,
        data: res.data,
      }
    );
    return res;
  },
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url;
    const data = error?.response?.data;

    console.log(
      "%c[HTTP ERROR <-]",
      "color:#ff9800;font-weight:900",
      { status, url, data, message: error?.message }
    );

    return Promise.reject(error);
  }
);