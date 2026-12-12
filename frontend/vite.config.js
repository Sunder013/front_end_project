import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: { chunkSizeWarningLimit: 650 },
  test: {
    environment: "jsdom",
    setupFiles: "./src/tests/setup.js",
    exclude: ["e2e/**", "node_modules/**"],
  },
});
