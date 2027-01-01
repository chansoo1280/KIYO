import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const MAX_STATES = 1000;
const MAX_COMMENT_STATES = 12;
const allowedStatuses = new Set(["equal", "different-or-test-failed", "failed"]);
const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[character]));
const safeSha = (value) => /^[0-9a-f]{40}$/i.test(value ?? "") ? value : "unknown";
const normalPath = (value) => String(value).replace(/\\/g, "/");
const stateKey = (value) => normalPath(value).split("/").filter(Boolean);
const safeCount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_STATES ? value : 0;
const isFile = (entry) => entry.isFile() && !entry.isSymbolicLink();
const regularFile = (filename) => existsSync(filename) && isFile(lstatSync(filename));

function pngPaths(root) {
  if (!existsSync(root)) return [];
  const result = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.isSymbolicLink()) visit(path.join(directory, entry.name));
      else if (isFile(entry) && entry.name.endsWith(".png")) {
        result.push(normalPath(path.relative(root, path.join(directory, entry.name))));
        if (result.length > MAX_STATES * 4) throw new Error("Visual report image limit exceeded");
      }
    }
  };
  visit(root);
  return result.sort();
}

function safeState(value) {
  const parts = stateKey(value);
  if (parts.length < 2 || !parts.every(part => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(part) && part !== "..")) return null;
  return parts.join("/");
}

export function buildVisualGallery(results, manifest, env = process.env) {
  const expectedRoot = path.join(results, "expected");
  const actualRoot = path.join(results, "candidate-captures");
  const resultRoot = path.join(results, "candidate-results");
  const expected = pngPaths(expectedRoot);
  const actual = pngPaths(actualRoot);
  if (expected.length > MAX_STATES || actual.length > MAX_STATES) throw new Error("Visual report state limit exceeded");
  const missing = expected.filter(state => !actual.includes(state));
  const added = actual.filter(state => !expected.includes(state));
  const rows = new Map();
  for (const state of missing) rows.set(state, { state, reason: "missing candidate", before: path.join(expectedRoot, state) });
  for (const state of added) rows.set(state, { state, reason: "new candidate", after: path.join(actualRoot, state) });
  for (const diff of pngPaths(resultRoot).filter(name => name.endsWith("-diff.png"))) {
    const parts = stateKey(diff);
    const stateName = parts.at(-1).replace(/-diff\.png$/, ".png");
    // Playwright names the test output directory with the project suffix; shot
    // names are unique within each project. Never evaluate any artifact code.
    const candidates = expected.filter(state => {
      const [project] = stateKey(state);
      return parts[0].endsWith("-" + project) && path.posix.basename(state) === stateName;
    });
    const state = candidates.length === 1 ? candidates[0] : "unmapped/" + diff;
    const before = path.join(resultRoot, diff.replace(/-diff\.png$/, "-expected.png"));
    const after = path.join(resultRoot, diff.replace(/-diff\.png$/, "-actual.png"));
    rows.set(state, {
      state, reason: "visual difference",
      before: existsSync(before) ? before : (candidates.length === 1 ? path.join(expectedRoot, state) : undefined),
      after: existsSync(after) ? after : (candidates.length === 1 ? path.join(actualRoot, state) : undefined),
      diff: path.join(resultRoot, diff),
    });
  }
  if (rows.size > MAX_STATES) throw new Error("Visual report changed state limit exceeded");
  const gallery = path.join(results, "gallery");
  const images = path.join(gallery, "images");
  mkdirSync(images, { recursive: true });
  const changed = [...rows.values()].sort((a, b) => a.state.localeCompare(b.state));
  const status = allowedStatuses.has(manifest.status) ? manifest.status : "failed";
  const beforeSha = safeSha(manifest.base);
  const afterSha = safeSha(manifest.candidate);
  const cards = changed.map((row, index) => {
    const panels = ["before", "after", "diff"].map((kind) => {
      const source = row[kind];
      if (!source || !regularFile(source)) return '<figure><figcaption>' + kind + '</figcaption><p>Not available</p></figure>';
      const filename = "state-" + (index + 1) + "-" + kind + ".png";
      copyFileSync(source, path.join(images, filename));
      return '<figure><figcaption>' + kind + '</figcaption><a href="images/' + filename + '"><img loading="lazy" src="images/' + filename + '" alt="' + kind + '"></a></figure>';
    }).join("");
    return '<section id="state-' + (index + 1) + '"><h2>' + escape(row.state) + '</h2><p>' + escape(row.reason) + '</p><div class="panels">' + panels + '</div></section>';
  }).join("");
  const countText = "Before " + expected.length + " / After " + actual.length + " / Changed " + changed.length + " / Missing " + missing.length + " / New " + added.length;
  const list = changed.map((row, index) => '<li><a href="#state-' + (index + 1) + '">' + escape(row.state) + '</a></li>').join("");
  const message = changed.length ? '<ol>' + list + '</ol>' : (status === "equal"
    ? "<p>No changed states. All compared screens matched the configured visual gate.</p>"
    : "<p>No visual diff image was available. The comparison failed or did not finish; inspect the full reports.</p>");
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Changed KIYO UI states</title><style>body{font:16px system-ui;margin:24px;color:#171717;background:#fafafa}main{max-width:1400px;margin:auto}h1,h2{overflow-wrap:anywhere}section{background:white;border:1px solid #ddd;padding:20px;margin:24px 0}a{color:#1756af}figure{min-width:210px;flex:1;margin:0;background:#f7f7f7;text-align:center;padding:8px}img{display:block;width:100%;height:auto;margin-top:8px}.panels{display:flex;flex-wrap:wrap;gap:16px}code{overflow-wrap:anywhere}</style><main><h1>Changed KIYO UI states</h1><p>Status: ' + escape(status) + '</p><p>Base <code>' + escape(beforeSha) + '</code><br>Candidate <code>' + escape(afterSha) + '</code></p><p>' + escape(countText) + '</p><p>Comparison failures only; insignificant browser color rounding does not count as a changed screen. Full capture evidence is retained outside this gallery.</p>' + message + cards + '</main></html>';
  writeFileSync(path.join(gallery, "index.html"), html);
  const changedNames = changed.map(row => safeState(row.state)).filter(Boolean).slice(0, MAX_COMMENT_STATES);
  const summary = {
    status, base: beforeSha, candidate: afterSha, expectedCount: expected.length,
    candidateCount: actual.length, changedCount: changed.length, missingCount: missing.length, addedCount: added.length,
    changedNames, gallery: "gallery/index.html",
  };
  writeFileSync(path.join(gallery, "summary.json"), JSON.stringify(summary, null, 2));
  if (env.GITHUB_OUTPUT) {
    const fields = { visual_status: status, visual_expected_count: safeCount(expected.length), visual_candidate_count: safeCount(actual.length), visual_changed_count: safeCount(changed.length), visual_missing_count: safeCount(missing.length), visual_added_count: safeCount(added.length), visual_changed_names: JSON.stringify(changedNames) };
    appendFileSync(env.GITHUB_OUTPUT, Object.entries(fields).map(([key, value]) => key + "=" + value + "\n").join(""));
  }
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, "\n### KIYO visual comparison\n\n- Base: `" + beforeSha + "`\n- Candidate: `" + afterSha + "`\n- Status: **" + status + "**\n- " + countText + "\n- Changed-only gallery: open `gallery/index.html` in the visual-regression artifact.\n" + changedNames.map(name => "- `" + name + "`\n").join(""));
  }
  return summary;
}
