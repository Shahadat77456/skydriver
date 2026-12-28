import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [react(), VitePWA({ registerType: "autoUpdate", manifest: false })],
  server: {
    host: "0.0.0.0",
    port: 3001,
    https: true,
    strictPort: true,
  },
});
