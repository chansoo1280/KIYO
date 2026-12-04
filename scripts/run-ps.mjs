import { spawnSync } from "node:child_process";

const [script, ...args] = process.argv.slice(2);
if (!script) {
  console.error("usage: node scripts/run-ps.mjs <script.ps1> [args...]");
  process.exit(2);
}

const candidates = process.platform === "win32" ? ["powershell", "pwsh"] : ["pwsh"];
for (const shell of candidates) {
  const result = spawnSync(
    shell,
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, ...args],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  if (result.error && result.error.code === "ENOENT") continue;
  if (process.platform === "win32" && result.status === 9009) continue;
  process.exit(result.status ?? 1);
}

console.error(
  "PowerShell을 찾을 수 없습니다. macOS/Linux에서는 PowerShell 7(pwsh)을 설치하세요: https://aka.ms/powershell",
);
process.exit(1);
