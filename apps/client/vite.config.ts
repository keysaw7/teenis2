import { defineConfig } from "vite";

export default defineConfig({
  // Accessible depuis un téléphone sur le même Wi-Fi.
  server: { host: true, port: 5173 },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
});
