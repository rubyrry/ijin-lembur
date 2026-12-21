import axios from "axios";

/** Client API aplikasi Ijin & Lembur (dev: proxy Vite /api -> :4010). */
const api = axios.create({
  baseURL: "/api",
  timeout: 30000,
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err?.response?.status === 401) {
      localStorage.removeItem("token");
      if (!location.pathname.startsWith("/login") && !location.pathname.startsWith("/cek/")) {
        location.href = "/login";
      }
    }
    return Promise.reject(err);
  }
);

/** Pesan error backend yang enak ditampilkan. */
export function pesanError(err: unknown): string {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || e?.message || "Terjadi kesalahan";
}

export default api;
