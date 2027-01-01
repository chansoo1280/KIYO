import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildVisualGallery } from "./visual-report.mjs";
import { APPROVED_BASE } from "./visual-approval.mjs";

const base = "0".repeat(40);
const candidate = "f".repeat(40);
const state = "phone/all-pages.spec.ts/account-search.png";
const stable = "phone/all-pages.spec.ts/home-empty.png";

function fixture(body) {
  const root = mkdtempSync(path.join(os.tmpdir(), "kiyo-visual-gallery-test-"));
  const file = (relative, content = "synthetic PNG placeholder") => {
    const filename = path.join(root, relative);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, content);
  };
  try {
    const env = { GITHUB_OUTPUT: path.join(root, "output"), GITHUB_STEP_SUMMARY: path.join(root, "step-summary") };
    return body({root, file, env, read: (relative) => readFileSync(path.join(root, relative), "utf8")});
  } finally {
    if (path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir())) throw new Error("Unexpected gallery test directory");
    rmSync(root, { recursive: true, force: true });
  }
}

test("unchanged gallery shows zero and omits even matching screen names", () => fixture(({root,file,env,read}) => {
  file("expected/" + state);
  file("candidate-captures/" + state);
  const summary = buildVisualGallery(root,{base,candidate,status:"equal"},env);
  assert.equal(summary.expectedCount,1);
  assert.equal(summary.candidateCount,1);
  assert.equal(summary.changedCount,0);
  assert.match(read("gallery/index.html"),/No changed states/);
  assert.doesNotMatch(read("gallery/index.html"),/account-search/);
  assert.match(read("output"),/visual_status=equal\n/);
  assert.match(read("step-summary"),/Changed 0/);
}));

test("changed gallery copies actual comparator images rather than incidental captures; excludes unchanged states", () => fixture(({root,file,env,read}) => {
  for (const name of [state,stable]) {
    file("expected/" + name, "baseline");
    file("candidate-captures/" + name, "captured");
  }
  const directory = "candidate-results/accounts-phone/";
  file(directory + "account-search-expected.png","before");
  file(directory + "account-search-actual.png","after");
  file(directory + "account-search-diff.png","diff");
  const summary = buildVisualGallery(root,{base,candidate,status:"different-or-test-failed"},env);
  assert.equal(summary.changedCount,1);
  assert.deepEqual(summary.changedNames,[state]);
  assert.match(read("gallery/index.html"),/account-search/);
  assert.doesNotMatch(read("gallery/index.html"),/home-empty/);
  assert.equal(read("gallery/images/state-1-before.png"),"before");
  assert.equal(read("gallery/images/state-1-after.png"),"after");
  assert.equal(read("gallery/images/state-1-diff.png"),"diff");
  assert.match(read("output"),/visual_changed_count=1\n/);
}));

test("missing/new states and failed comparison are reported; malicious state names are escaped and omitted from PR output", () => fixture(({root,file,env,read}) => {
  // Windows filenames cannot contain angle brackets, so the ampersand is
  // sufficient to verify output escaping without platform-dependent fixtures.
  file("expected/phone/all-pages.spec.ts/bad&name.png");
  file("candidate-captures/compact/all-pages.spec.ts/new.png");
  const summary = buildVisualGallery(root,{base,candidate,status:"failed"},env);
  assert.equal(summary.changedCount,2);
  assert.equal(summary.missingCount,1);
  assert.equal(summary.addedCount,1);
  assert.deepEqual(summary.changedNames,["compact/all-pages.spec.ts/new.png"]);
  assert.match(read("gallery/index.html"),/bad&amp;name/);
  assert.doesNotMatch(read("gallery/index.html"),/bad&name/);
  assert.doesNotMatch(read("output"),/bad&name/);
}));

test("an early failure with no files does not claim equality", () => fixture(({root,env,read}) => {
  const summary = buildVisualGallery(root,{base,candidate,status:"failed"},env);
  assert.equal(summary.changedCount,0);
  assert.match(read("gallery/index.html"),/failed or did not finish/);
  assert.doesNotMatch(read("gallery/index.html"),/All compared screens matched/);
}));

test("a fabricated approval record in the manifest cannot hide a real comparison failure", () => fixture(({root,file,env,read}) => {
  for (const dir of ["expected","candidate-captures"]) file(dir + "/" + state);
  const directory = "candidate-results/accounts-phone/";
  file(directory + "account-search-expected.png","before");
  file(directory + "account-search-actual.png","after");
  file(directory + "account-search-diff.png","diff");
  const summary = buildVisualGallery(root,{base:APPROVED_BASE,candidate,status:"different-or-test-failed",approvedRecords:[{state,diff:directory + "account-search-diff.png"}]},env);
  assert.equal(summary.changedCount,1);
  assert.equal(summary.approvedCount,0);
  assert.match(read("gallery/index.html"),/Unapproved differences/);
  assert.match(read("gallery/index.html"),/Approval verification failed/);
}));
test("success status cannot conceal a missing exact approval", () => fixture(({root,file,env,read}) => {
  file("expected/" + state);
  file("candidate-captures/" + state);
  const summary = buildVisualGallery(root,{base:APPROVED_BASE,candidate,status:"equal-with-approved-changes"},env);
  assert.equal(summary.status,"different-or-test-failed");
  assert.match(read("gallery/index.html"),/Approval verification failed/);
  assert.doesNotMatch(read("output"),/visual_status=equal-with-approved-changes/);
}));