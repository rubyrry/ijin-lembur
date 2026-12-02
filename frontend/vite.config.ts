import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Port dev 5190 (HRIS memakai 8093) — terpisah dari HRIS.
export default defineConfig({
  plugins: [vue()],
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
      "/lampiran": {
        target: "http://localhost:4010",
        changeOrigin: true,
      },
    },
  },
});
