// OS에 맞는 Gradle wrapper(gradlew / gradlew.bat)를 android/ 폴더에서 실행한다.
// 사용: node scripts/gradlew.mjs <task...>
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const androidDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "android");
const isWindows = process.platform === "win32";
const wrapper = isWindows ? "gradlew.bat" : "./gradlew";

const result = spawnSync(wrapper, process.argv.slice(2), {
  cwd: androidDir,
  stdio: "inherit",
  shell: isWindows,
});

process.exit(result.status ?? 1);
