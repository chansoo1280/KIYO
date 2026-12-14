import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import fs from "fs";
import type { Plugin } from "vite";
import pkg from "./package.json" with { type: "json" };
import { ossLicensesPlugin } from "./scripts/licenses/ossLicensesPlugin.ts";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const contentSecurityPolicy = (): Plugin => ({
  name: "kiyo-content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
      injectTo: "head-prepend",
    },
  ],
});

const moveSourcemapsOutOfBundle = (): Plugin => ({
  name: "kiyo-move-sourcemaps",
  apply: "build",
  writeBundle(options, bundle) {
    const outDir = options.dir ?? path.resolve(__dirname, "dist");
    const targetDir = path.resolve(__dirname, "release-sourcemaps", pkg.version);
    for (const fileName of Object.keys(bundle)) {
      if (!fileName.endsWith(".map")) continue;
      const source = path.join(outDir, fileName);
      if (!fs.existsSync(source)) continue;
      const target = path.join(targetDir, fileName);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.renameSync(source, target);
    }
  },
});

export default defineConfig({
  build: {
    sourcemap: "hidden",
  },
  server: {
    host: "0.0.0.0",
  },
  plugins: [
    react(),
    svgr(),
    tailwindcss(),
    contentSecurityPolicy(),
    moveSourcemapsOutOfBundle(),
    ossLicensesPlugin(__dirname),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          setupFiles: [
            "./src/test/unit.setup.ts",
          ],
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
          ],
          exclude: [
            "src/**/*.integration.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "jsdom",
          setupFiles: [
            "./src/test/integration.setup.ts",
          ],
          include: [
            "src/**/*.integration.test.ts",
          ],
        },
      },
    ],
  },
});
