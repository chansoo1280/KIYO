import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildVisualGallery } from "./visual-report.mjs";
import { validateApprovalAudits } from "./visual-approval.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const baseArg = process.argv.indexOf("--base");
const requested = baseArg >= 0 ? process.argv[baseArg + 1] : undefined;
if (!requested || requested.startsWith("-")) throw new Error("Usage: npm run test:visual -- --base <commit>");
const git = (args, options = {}) => {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", ...options });
  if (result.error || result.status !== 0) throw new Error(`Git failed: ${args[0]}\n${result.error ?? result.stderr}`);
  return result.stdout?.trim();
};
const base = git(["rev-parse", "--verify", `${requested}^{commit}`]);
const candidate = git(["rev-parse", "HEAD"]);
const worktree = mkdtempSync(path.join(os.tmpdir(), "kiyo-visual-base-"));
const results = path.join(root, "e2e-results", "visual", `${base.slice(0, 8)}-${candidate.slice(0, 8)}-${randomUUID().slice(0, 8)}`);
mkdirSync(results, { recursive: true });
const manifest = { base, candidate, candidateDirty: Boolean(git(["status", "--porcelain"])), status: "running" };
const manifestPath = path.join(results, "manifest.json");
const saveManifest = () => writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
saveManifest();
console.log(`Visual regression: ${base} -> ${candidate}\nArtifacts: ${results}`);
let added = false;
try {
  git(["worktree", "add", "--detach", worktree, base], { stdio: "inherit" });
  added = true;
  const npmCli = process.env.npm_execpath;
  if (!npmCli) throw new Error("Run this command through npm run test:visual");
  const install = spawnSync(process.execPath, [npmCli, "ci", "--no-audit", "--no-fund", ...(process.env.VISUAL_NPM_OFFLINE === "true" ? ["--offline"] : [])], { cwd: worktree, stdio: "inherit" });
  if (install.status !== 0) throw new Error("Base dependency installation failed");
  const cli = path.join(root, "node_modules", "@playwright", "test", "cli.js");
  const run = (phase, appRoot, update) => {
    const result = spawnSync(process.execPath, [cli, "test", "--config=playwright.visual.config.ts", `--update-snapshots=${update}`], {
      cwd: root, stdio: "inherit", env: { ...process.env, VISUAL_APP_ROOT: appRoot, VISUAL_PHASE: phase, VISUAL_RESULTS_DIR: results, VISUAL_BASE_COMMIT: base },
    });
    return result.status ?? 1;
  };
  manifest.baseResult = run("base", worktree, "all");
  if (manifest.baseResult !== 0) throw new Error("Base fixture failed; candidate was not rebaselined");
  const images = (dir) => existsSync(dir)
    ? readdirSync(dir, { recursive: true }).filter(file => file.endsWith(".png")).sort()
    : [];
  const expected = images(path.join(results, "expected"));
  manifest.expectedCount = expected.length;
  if (expected.length === 0) throw new Error("No baseline screenshots generated");
  manifest.candidateResult = run("candidate", root, "none");
  const actual = images(path.join(results, "candidate-captures"));
  manifest.candidateCount = actual.length;
  manifest.missingCandidateStates = expected.filter(file => !actual.includes(file));
  manifest.unexpectedCandidateStates = actual.filter(file => !expected.includes(file));
  if (manifest.missingCandidateStates.length || manifest.unexpectedCandidateStates.length) manifest.candidateResult = 1;
  const approval = validateApprovalAudits(results, base);
  manifest.approvedRecords = approval.records;
  manifest.approvalErrors = approval.errors;
  if (approval.errors.length) {
    console.error("Approved visual comparisons were not fully verified", approval.errors);
    manifest.candidateResult = 1;
  }
  manifest.status = manifest.candidateResult === 0
    ? (approval.records.length ? "equal-with-approved-changes" : "equal")
    : "different-or-test-failed";
  process.exitCode = manifest.candidateResult;
} catch (error) {
  manifest.status = "failed";
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    manifest.gallery = buildVisualGallery(results, manifest);
    if ((manifest.status === "equal" || manifest.status === "equal-with-approved-changes") && (manifest.gallery.status !== manifest.status || manifest.gallery.changedCount !== 0 || manifest.gallery.approvedCount !== (manifest.approvedRecords ?? []).length)) {
      throw new Error("Successful result unexpectedly contains unapproved changed states");
    }
  } catch (error) {
    manifest.galleryError = "Visual gallery generation failed";
    manifest.status = "failed";
    console.error(error);
    process.exitCode = 1;
  }
  saveManifest();
  if (added) {
    try { git(["worktree", "remove", "--force", worktree], { stdio: "inherit" }); }
    catch (error) { console.error(error); process.exitCode = 1; }
  } else rmSync(worktree, { recursive: true, force: true });
}
