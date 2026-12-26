import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// No desenvolvimento, a API roda na porta 3000 e o GeoServer na 8086 (ver docker-compose.yml).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/mapas": {
        target: "http://127.0.0.1:8086",
        rewrite: (caminho) => caminho.replace(/^\/mapas/, "/geoserver/painel/wms"),
      },
    },
  },
});
