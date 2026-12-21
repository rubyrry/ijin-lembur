import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Vite default SPA fallback menganggap URL bertitik (mis. TIK.202612.0038) sebagai file statis -> 404.
// Rewrite request navigasi HTML untuk route /approval/ & /riwayat/ ke /index.html.
function spaDotFallback() {
  const middleware = (req: any, _res: any, next: any) => {
    if (
      req.method === "GET" &&
      String(req.headers?.accept || "").includes("text/html") &&
      typeof req.url === "string" &&
      /^\/(approval|riwayat|cek)\//.test(req.url)
    ) {
      req.url = "/index.html";
    }
    next();
  };
  return {
    name: "spa-dot-fallback",
    configureServer(server: any) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(middleware);
    },
  };
}

// Port dev 5190 (HRIS memakai 8093) — terpisah dari HRIS.
export default defineConfig({
  plugins: [vue(), spaDotFallback()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    // host: true -> listen di semua interface (0.0.0.0) supaya bisa dibuka
    // dari HP lewat IP komputer, bukan hanya localhost.
    host: true,
    port: 5190,
    proxy: {
      "/api": {
        target: "http://localhost:4010",
        changeOrigin: true,
      },
    },
  },
});
