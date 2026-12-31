import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// A separate entry keeps the website, 3D campus, reports and OCR out of the APK.
export default defineConfig({
  root: "mobile",
  base: "/mobile/",
  publicDir: false,
  plugins: [react()],
  build: { outDir: "../dist/mobile", emptyOutDir: true, target: "es2020" },
});
