import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    allowedHosts: ["scone-hatchling-relenting.ngrok-free.dev"],
  },
  build: {
    rollupOptions: {
      input: {
        app: resolve(process.cwd(), "index.html"),
      },
      output: {
        manualChunks: undefined,

        entryFileNames: "[name].js",
        chunkFileNames: "[name].js",

        assetFileNames: "[name][extname]",
      },
    },
  },
});
