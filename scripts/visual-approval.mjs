import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";

// Only the exact images explicitly approved by the owner. A new base, different
// screenshot, new state, incomplete evidence, or changed PNG bytes cannot inherit it.
export const APPROVED_BASE = "33a3995303a4b39541a893d38762984fe10d6ba0";
export const APPROVAL_SOURCE = "https://github.com/chansoo1280/KIYO/actions/runs/53063984603/artifacts/18370808888";
const approved = Object.freeze({
  "phone/all-pages.spec.ts/auth-wrong-pin.png": Object.freeze({
    before: "0ba91c73fd963a8c8eda8ffbb2d42c48865c35f51bd68ee808a4c302051d6109",
    after: "2a6f68e1595fe7448bd6c3dcd1c10c459fe0ef1bb8a5b0adb6170fa4995b3a9e",
  }),
  "compact/all-pages.spec.ts/auth-wrong-pin.png": Object.freeze({
    before: "1eca5aa5152448d3ea2979af0fdf58b9e9967e84590371ce33be652dccd390cd",
    after: "37aa433637675ea7c22bbb003726032b243fee3b5a63b0ba8c6824583c90c3bd",
  }),
});
export const approvalFor = (base, state) =>
  base === APPROVED_BASE && Object.hasOwn(approved, state) ? approved[state] : undefined;
export const activeApprovalStates = (base) => base === APPROVED_BASE ? Object.keys(approved).sort() : [];
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const matchesPair = (pair, before, after) => Boolean(pair &&
  sha256(before) === pair.before && sha256(after) === pair.after);

function within(root, filename) {
  const relative = path.relative(root, filename);
  if (!relative || relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error("Approval evidence path escaped its result directory");
  }
  return relative.split(path.sep).join("/");
}
function fileInside(root, filename) {
  const resolvedRoot = realpathSync(root);
  const full = path.resolve(root, filename);
  within(root, full);
  const stat = lstatSync(full);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Approval evidence is not a regular file");
  within(resolvedRoot, realpathSync(full));
  return full;
}
const auditFilename = (root, state) => path.join(root, "approved", state + ".json");
function evidencePaths(root, state, evidence) {
  const project = state.split("/")[0];
  const name = path.posix.basename(state, ".png");
  const files = {
    before: fileInside(root, path.join("expected", state)),
    actual: fileInside(root, evidence.actual),
    expected: fileInside(root, evidence.expected),
    diff: fileInside(root, evidence.diff),
  };
  const outputDir = path.dirname(files.actual);
  const relativeDir = within(root, outputDir);
  if (!relativeDir.startsWith("candidate-results/") ||
      !path.basename(outputDir).endsWith("-" + project) ||
      files.actual !== path.join(outputDir, name + "-actual.png") ||
      files.expected !== path.join(outputDir, name + "-expected.png") ||
      files.diff !== path.join(outputDir, name + "-diff.png")) {
    throw new Error("Approval requires the original comparator expected/actual/diff from the exact state");
  }
  return files;
}
function verifyPair(root, base, state, evidence) {
  const pair = approvalFor(base, state);
  if (!pair) throw new Error("No explicit approval for this base and state");
  const files = evidencePaths(root, state, evidence);
  const before = readFileSync(files.before);
  const after = readFileSync(files.actual);
  if (!matchesPair(pair, before, after) || sha256(readFileSync(files.expected)) !== pair.before) {
    throw new Error("Approved visual state PNG SHA256 did not match the exact reviewed pair: " + state);
  }
  return { pair, files };
}
export function acceptApprovedComparison({ results, base, state, actual, expected, diff }) {
  const root = path.resolve(results);
  const evidence = { actual, expected, diff };
  const { pair, files } = verifyPair(root, base, state, evidence);
  const capture = path.join(root, "candidate-captures", state);
  mkdirSync(path.dirname(capture), { recursive: true });
  // Use the comparator's exact actual PNG, not a second asynchronously captured frame.
  within(realpathSync(root), realpathSync(path.dirname(capture)));
  if (existsSync(capture) && sha256(readFileSync(fileInside(root, capture))) !== pair.after) throw new Error("Conflicting approved candidate capture");
  if (!existsSync(capture)) copyFileSync(files.actual, capture);
  const audit = {
    base, state, before: pair.before, after: pair.after, source: APPROVAL_SOURCE,
    actual: within(root, files.actual), expected: within(root, files.expected), diff: within(root, files.diff),
  };
  const filename = auditFilename(root, state);
  mkdirSync(path.dirname(filename), { recursive: true });
  writeFileSync(filename, JSON.stringify(audit, null, 2), { flag: "wx" });
  return audit;
}
export function validateApprovalAudits(results, base) {
  const root = path.resolve(results);
  const records = [];
  const errors = [];
  const active = activeApprovalStates(base);
  const auditRoot = path.join(root, "approved");
  if (existsSync(auditRoot)) {
    try {
      if (lstatSync(auditRoot).isSymbolicLink()) throw new Error("Unexpected approval directory link");
      const auditFiles = readdirSync(auditRoot, { recursive: true, withFileTypes: true });
      const allowedFiles = new Set(active.map(state => state + ".json"));
      if (auditFiles.length > 20) throw new Error("Unexpected approval audit count");
      for (const entry of auditFiles) {
        if (entry.isSymbolicLink()) throw new Error("Unexpected approval audit link");
        if (entry.isDirectory()) continue;
        const relative = path.relative(auditRoot, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
        if (!entry.isFile() || !allowedFiles.has(relative)) throw new Error("Unexpected approval audit: " + relative);
      }
    } catch (error) { errors.push(error instanceof Error ? error.message : "Unexpected approval audit"); }
  }
  for (const state of active) {
    try {
      const filename = fileInside(root, auditFilename(root, state));
      if (lstatSync(filename).size > 4096) throw new Error("Approval audit exceeded limit");
      const record = JSON.parse(readFileSync(filename, "utf8"));
      if (record.base !== base || record.state !== state || record.source !== APPROVAL_SOURCE) throw new Error("Approval audit identity mismatch");
      const { pair, files } = verifyPair(root, base, state, record);
      const capture = fileInside(root, path.join("candidate-captures", state));
      if (record.before !== pair.before || record.after !== pair.after ||
          sha256(readFileSync(capture)) !== pair.after) throw new Error("Approval audit capture hash mismatch");
      records.push({
        state, before: pair.before, after: pair.after, source: APPROVAL_SOURCE,
        actual: within(root, files.actual), expected: within(root, files.expected), diff: within(root, files.diff),
      });
    } catch (error) { errors.push(state + ": " + (error instanceof Error ? error.message : "invalid evidence")); }
  }
  return { records, errors };
}
