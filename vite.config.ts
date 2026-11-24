import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Builds ONE self-contained HTML file (dist/index.html) that runs offline
// by double-click in any modern browser. No server, no install.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: "es2020", assetsInlineLimit: 100_000_000 },
  test: { include: ["src/**/*.test.ts"] },
} as any);
