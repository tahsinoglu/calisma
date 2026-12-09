import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Excalidraw paketlerini derlenmiş dist yerine kaynak koddan çöz
    conditions: ["excalidraw-source"],
  },
  define: {
    // Excalidraw kaynağının beklediği derleme zamanı değişkenleri
    "import.meta.env.PKG_NAME": JSON.stringify(""),
    "import.meta.env.PKG_VERSION": JSON.stringify(""),
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4000,
  },
  server: { port: 5173, host: true },
});
