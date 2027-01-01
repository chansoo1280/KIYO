import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const appRoot = process.env.VISUAL_APP_ROOT;
const results = process.env.VISUAL_RESULTS_DIR;
const phase = process.env.VISUAL_PHASE;
if (!appRoot || !results || (phase !== "base" && phase !== "candidate")) {
  throw new Error("Run via npm run test:visual -- --base <commit>");
}
const port = Number(process.env.VISUAL_PORT ?? "3239");
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e/visual",
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 180_000,
  reporter: [["list"], ["html", { outputFolder: path.join(results, `${phase}-report`), open: "never" }]],
  outputDir: path.join(results, `${phase}-results`),
  snapshotPathTemplate: path.join(results, "expected", "{projectName}", "{testFilePath}", "{arg}{ext}"),
  expect: { toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css", maxDiffPixels: 0, threshold: 0.01, timeout: 15_000 } },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: url,
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    deviceScaleFactor: 1,
    hasTouch: true,
    actionTimeout: 12_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: { viewport: { width: 384, height: 796 } } },
    { name: "compact", use: { viewport: { width: 320, height: 568 } } },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: appRoot,
    env: { VITE_E2E: "true" },
    url,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
