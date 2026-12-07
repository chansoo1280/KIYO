import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PROFILE = process.env.HERMES_IMPLEMENT_PROFILE ?? "spec-kit";
const MODEL = process.env.HERMES_IMPLEMENT_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b:free";
const PROVIDER = process.env.HERMES_IMPLEMENT_PROVIDER ?? "openrouter";
const TIMEOUT_MINUTES = Number(process.env.HERMES_IMPLEMENT_TIMEOUT_MINUTES ?? 90);
const TAIL_LINES = 30;
const SUMMARY_START = "=== HERMES SUMMARY ===";
const SUMMARY_END = "=== END ===";

function usage() {
  console.error(
    "usage: node .claude/skills/hermes-implement/scripts/run.mjs <tasks.md|plan.md|feature dir> [--fix <issues.md>] [--verify-only]",
  );
  process.exit(2);
}

function parseArgs(argv) {
  const options = { target: null, fixFile: null, verifyOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--fix") options.fixFile = argv[++i];
    else if (arg === "--verify-only") options.verifyOnly = true;
    else if (!options.target) options.target = arg;
    else usage();
  }
  if (!options.target && !options.verifyOnly) usage();
  return options;
}

function git(args) {
  const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return result.stdout ?? "";
}

function featureDir(target) {
  const resolved = path.resolve(target);
  return fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
    ? resolved
    : path.dirname(resolved);
}

function relative(p) {
  return path.relative(process.cwd(), p).split(path.sep).join("/");
}

function docList(target) {
  const dir = featureDir(target);
  const names = ["spec.md", "plan.md", "tasks.md", "data-model.md", "research.md", "quickstart.md"];
  const found = names.map((n) => path.join(dir, n)).filter((p) => fs.existsSync(p));
  const contracts = path.join(dir, "contracts");
  if (fs.existsSync(contracts)) found.push(contracts);
  return found.map(relative);
}

const RULES = `Rules:
- Follow CONSTITUTION.md strictly.
- Write no code comments. The only allowed comments are tool directives (eslint-disable with "-- reason" on the same line, @ts-expect-error, @vite-ignore) and a single-line doc reference such as "// 참고: docs/specs/<feature>/plan.md 3장".
- Never leave commented-out code, TODOs, or console.log debugging.
- Add or update tests for every behavior the tasks require.
- Do not run git commit, push, branch, checkout, switch, stash, reset, or clean. Leave all changes in the working tree.
- Do not edit spec.md or plan.md. In tasks.md only tick checkboxes.
- Do not add dependencies unless the plan names them.
- Before you finish, run "npm run lint" and "npm run check" and fix every failure they report.`;

const SUMMARY_FORMAT = `End your final reply with exactly this block and nothing after it:
${SUMMARY_START}
status: done | partial | blocked
tasks_done: <task ids, comma separated>
tasks_left: <task ids, or none>
checks: lint=<pass|fail> check=<pass|fail>
notes: <at most 5 short lines on anything the reviewer must know>
${SUMMARY_END}`;

function buildPrompt(options) {
  const docs = options.target ? docList(options.target) : [];
  const docLine = docs.length ? `Feature documents: ${docs.join(", ")}` : "";
  if (options.fixFile) {
    const issues = fs.readFileSync(options.fixFile, "utf8");
    return `You are continuing an implementation in this repository. A reviewer checked your uncommitted changes and found the problems below. Fix all of them without undoing correct work.
${docLine}

Problems:
${issues}

${RULES}

${SUMMARY_FORMAT}`;
  }
  return `You are implementing a feature in this repository. Work only inside the current directory.
${docLine}
Read CONSTITUTION.md and every feature document listed. Implement every unchecked task in tasks.md in order, following plan.md, and tick each task "[X]" in tasks.md as you finish it. If there is no tasks.md, implement plan.md in full.

${RULES}

${SUMMARY_FORMAT}`;
}

function tail(text, lines) {
  return text.trimEnd().split(/\r?\n/).slice(-lines).join("\n");
}

function extractSummary(log) {
  const start = log.lastIndexOf(SUMMARY_START);
  if (start === -1) return `(no summary block; last ${TAIL_LINES} lines)\n${tail(log, TAIL_LINES)}`;
  const end = log.indexOf(SUMMARY_END, start);
  const block = end === -1 ? log.slice(start) : log.slice(start, end + SUMMARY_END.length);
  return block.split(/\r?\n/).slice(0, 20).join("\n");
}

function runHermes(prompt, runDir) {
  const logPath = path.join(runDir, "hermes.log");
  const usagePath = path.join(runDir, "usage.json");
  fs.writeFileSync(path.join(runDir, "prompt.txt"), prompt);
  const out = fs.openSync(logPath, "w");
  const started = Date.now();
  const result = spawnSync(
    "hermes",
    ["-p", PROFILE, "-z", prompt, "-m", MODEL, "--provider", PROVIDER, "--usage-file", usagePath],
    { stdio: ["ignore", out, out], timeout: TIMEOUT_MINUTES * 60 * 1000, windowsHide: true },
  );
  fs.closeSync(out);
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  let usageLine = "usage: unavailable";
  if (fs.existsSync(usagePath)) {
    const u = JSON.parse(fs.readFileSync(usagePath, "utf8"));
    usageLine = `model=${u.model} tokens=${u.total_tokens} api_calls=${u.api_calls} completed=${u.completed} exit_reason=${u.turn_exit_reason}`;
  }
  const status = result.error ? `error=${result.error.code}` : `exit=${result.status}`;
  console.log(`hermes: ${status} minutes=${minutes} ${usageLine}`);
  console.log(extractSummary(fs.readFileSync(logPath, "utf8")));
}

function runCheck(name, script, runDir) {
  const result = spawnSync("npm", ["run", script], {
    encoding: "utf8",
    shell: process.platform === "win32",
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  fs.writeFileSync(path.join(runDir, `${name}.log`), output);
  return { name, ok: result.status === 0, output };
}

function failureExcerpt(output) {
  const lines = output.split(/\r?\n/);
  const interesting = lines.filter(
    (l) =>
      /error|fail|✗|×|AssertionError|Expected|Received/i.test(l) ||
      /^\S.*\.(ts|tsx|js|jsx|mjs|cjs)$/.test(l.trim()),
  );
  const picked = interesting.length ? interesting.slice(0, TAIL_LINES) : lines.slice(-TAIL_LINES);
  return picked.join("\n");
}

const CODE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|kt|java|css)$/;
const ALLOWED_COMMENT = /eslint-disable[^\n]*--|@ts-expect-error|@ts-ignore|@vite-ignore|(결정|참고):|^\s*(\/\/|\/\*|\*)\s*https?:\/\/\S+\s*$/;
const COMMENT = /(^|[^:"'`])\/\/|\/\*|^\s*\*\s/;

function suspiciousComments() {
  const hits = [];
  let file = null;
  let line = 0;
  for (const raw of git(["diff", "-U0", "HEAD"]).split(/\r?\n/)) {
    if (raw.startsWith("+++ ")) {
      file = raw.slice(6);
      continue;
    }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) {
      line = Number(hunk[1]);
      continue;
    }
    if (raw.startsWith("+") && file && CODE_FILE.test(file)) {
      const text = raw.slice(1);
      if (COMMENT.test(text) && !ALLOWED_COMMENT.test(text)) hits.push(`${file}:${line}: ${text.trim()}`);
      line++;
    }
  }
  const untracked = git(["ls-files", "--others", "--exclude-standard"]).split(/\r?\n/).filter((f) => CODE_FILE.test(f));
  for (const f of untracked) {
    fs.readFileSync(f, "utf8")
      .split(/\r?\n/)
      .forEach((text, i) => {
        if (COMMENT.test(text) && !ALLOWED_COMMENT.test(text)) hits.push(`${f}:${i + 1}: ${text.trim()}`);
      });
  }
  return hits;
}

function changedFiles() {
  const status = git(["status", "--short"]).trimEnd().split(/\r?\n/).filter(Boolean);
  const stat = git(["diff", "--shortstat", "HEAD"]).trim();
  return { status, stat };
}

function verify(runDir) {
  const checks = [
    runCheck("lint", "lint", runDir),
    runCheck("typecheck", "typecheck", runDir),
    runCheck("test", "test", runDir),
  ];
  console.log(`verify: ${checks.map((c) => `${c.name}=${c.ok ? "PASS" : "FAIL"}`).join(" ")}`);
  for (const c of checks.filter((c) => !c.ok)) {
    console.log(`--- ${c.name} (full log: ${relative(path.join(runDir, `${c.name}.log`))}) ---`);
    console.log(failureExcerpt(c.output));
  }
  const comments = suspiciousComments();
  console.log(`comments: ${comments.length} suspicious`);
  if (comments.length) console.log(comments.slice(0, 20).join("\n"));
  const { status, stat } = changedFiles();
  console.log(`changed: ${status.length} files${stat ? ` (${stat})` : ""}`);
  console.log(status.slice(0, 40).join("\n"));
  return checks.every((c) => c.ok) && comments.length === 0;
}

const options = parseArgs(process.argv.slice(2));
const gitDir = git(["rev-parse", "--git-dir"]).trim();
const runDir = path.join(gitDir, "hermes-runs", new Date().toISOString().replace(/[:.]/g, "-"));
fs.mkdirSync(runDir, { recursive: true });
console.log(`run: ${relative(runDir)}`);
if (!options.verifyOnly) runHermes(buildPrompt(options), runDir);
process.exit(verify(runDir) ? 0 : 1);
