import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { APPROVED_BASE, approvalFor, activeApprovalStates, matchesPair, sha256, acceptApprovedComparison, validateApprovalAudits } from "./visual-approval.mjs";

const phone = "phone/all-pages.spec.ts/auth-wrong-pin.png";
const compact = "compact/all-pages.spec.ts/auth-wrong-pin.png";
const otherBase = "0".repeat(40);

function fixture(body) {
  const root = mkdtempSync(path.join(os.tmpdir(), "kiyo-approval-test-"));
  const file = (name, content = "synthetic-not-an-approved-image") => {
    const filename = path.join(root, name);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, content);
    return filename;
  };
  try { return body(root, file); }
  finally {
    if (path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir())) throw new Error("Unexpected test directory");
    rmSync(root, { recursive: true, force: true });
  }
}

test("only two named PIN states and the exact reviewed base are eligible", () => {
  assert.deepEqual(activeApprovalStates(APPROVED_BASE), [compact, phone]);
  assert.deepEqual(activeApprovalStates(otherBase), []);
  assert.equal(approvalFor(APPROVED_BASE, "phone/all-pages.spec.ts/licenses.png"), undefined);
  assert.equal(approvalFor(APPROVED_BASE, "wide/all-pages.spec.ts/auth-wrong-pin.png"), undefined);
  assert.equal(approvalFor(otherBase, phone), undefined);
  assert.equal(approvalFor(APPROVED_BASE, "constructor"), undefined);
  assert.equal(approvalFor(APPROVED_BASE, phone).before, "0ba91c73fd963a8c8eda8ffbb2d42c48865c35f51bd68ee808a4c302051d6109");
  assert.equal(approvalFor(APPROVED_BASE, phone).after, "2a6f68e1595fe7448bd6c3dcd1c10c459fe0ef1bb8a5b0adb6170fa4995b3a9e");
  assert.notDeepEqual(approvalFor(APPROVED_BASE, compact), approvalFor(APPROVED_BASE, phone));
});

test("exact SHA256 pair matching rejects any byte changed on either side", () => {
  const before = Buffer.from("synthetic before PNG byte sample");
  const after = Buffer.from("synthetic after PNG byte sample");
  const pair = { before: sha256(before), after: sha256(after) };
  assert.equal(matchesPair(pair, before, after), true);
  assert.equal(matchesPair(pair, Buffer.concat([before, Buffer.from([0])]), after), false);
  assert.equal(matchesPair(pair, before, Buffer.concat([after, Buffer.from([0])])), false);
  assert.equal(matchesPair(pair, after, before), false);
  assert.equal(matchesPair(undefined, before, after), false);
});

test("unreviewed current PNG, wrong screen or forged comparator folder never authorizes", () => fixture((root, file) => {
  file("expected/" + phone);
  const actual = file("candidate-results/test-phone/auth-wrong-pin-actual.png");
  const expected = file("candidate-results/test-phone/auth-wrong-pin-expected.png");
  const diff = file("candidate-results/test-phone/auth-wrong-pin-diff.png");
  const args = {results: root, base: APPROVED_BASE, state: phone, actual, expected, diff};
  assert.throws(() => acceptApprovedComparison(args), /SHA256 did not match/);
  assert.throws(() => acceptApprovedComparison({...args, state:"phone/all-pages.spec.ts/licenses.png"}), /No explicit approval/);
  assert.throws(() => acceptApprovedComparison({...args, base:otherBase}), /No explicit approval/);
  const wrongFolder = file("candidate-results/test-compact/auth-wrong-pin-actual.png");
  assert.throws(() => acceptApprovedComparison({...args, actual:wrongFolder}), /exact state/);
}));

test("missing or fabricated audit records fail closed; future base carries no exception", () => fixture((root, file) => {
  assert.equal(validateApprovalAudits(root, APPROVED_BASE).records.length, 0);
  assert.equal(validateApprovalAudits(root, APPROVED_BASE).errors.length, 2);
  file("approved/" + phone + ".json", JSON.stringify({ base: APPROVED_BASE, state: phone, actual: "fake.png" }));
  const outcome = validateApprovalAudits(root, APPROVED_BASE);
  assert.equal(outcome.records.length, 0);
  assert.equal(outcome.errors.length, 2);
  assert.equal(validateApprovalAudits(root, otherBase).records.length,0);
  assert.match(validateApprovalAudits(root, otherBase).errors.join(" "),/Unexpected approval audit/);
}));

test("an additional approval record is rejected instead of silently extending the scope", () => fixture((root,file) => {
  file("approved/phone/all-pages.spec.ts/licenses.png.json","{}");
  const outcome = validateApprovalAudits(root, APPROVED_BASE);
  assert.equal(outcome.records.length,0);
  assert.match(outcome.errors.join(" "),/Unexpected approval audit/);
}));

test("PR #187 approves only the exact two reviewed licenses states for its own base", () => {
  const base = "1fdb5b637125906637c0576e908ee6bb6d6ab275";
  const folder = new URL("../docs/reviews/2027-01-02-oss-license-visual/", import.meta.url);
  const states = ["compact/all-pages.spec.ts/licenses.png", "phone/all-pages.spec.ts/licenses.png"];
  assert.deepEqual(activeApprovalStates(base), states);
  assert.equal(approvalFor(base, phone), undefined);
  assert.equal(approvalFor(base, "constructor"), undefined);
  assert.equal(approvalFor("constructor", states[0]), undefined);
  for (const state of states) {
    const device = state.split("/")[0];
    const before = readFileSync(new URL(device + "-expected.png", folder));
    const after = readFileSync(new URL(device + "-actual.png", folder));
    assert.equal(matchesPair(approvalFor(base, state), before, after), true);
    assert.equal(matchesPair(approvalFor(base, state), before, Buffer.concat([after, Buffer.from([0])])), false);
    assert.equal(approvalFor(APPROVED_BASE, state), undefined);
    assert.equal(approvalFor(otherBase, state), undefined);
  }
});

test("PR #187 audits both exact image pairs and rejects wrong source or bytes", () => fixture((root, file) => {
  const base = "1fdb5b637125906637c0576e908ee6bb6d6ab275";
  const folder = new URL("../docs/reviews/2027-01-02-oss-license-visual/", import.meta.url);
  for (const device of ["compact", "phone"]) {
    const state = device + "/all-pages.spec.ts/licenses.png";
    const before = readFileSync(new URL(device + "-expected.png", folder));
    const after = readFileSync(new URL(device + "-actual.png", folder));
    const diffBytes = readFileSync(new URL(device + "-diff.png", folder));
    file("expected/" + state, before);
    const output = "candidate-results/licenses-" + device + "/licenses";
    const actual = file(output + "-actual.png", after);
    const expected = file(output + "-expected.png", before);
    const diff = file(output + "-diff.png", diffBytes);
    acceptApprovedComparison({results: root, base, state, actual, expected, diff});
  }
  const outcome = validateApprovalAudits(root, base);
  assert.equal(outcome.records.length, 2);
  assert.deepEqual(outcome.errors, []);
  const audit = "approved/compact/all-pages.spec.ts/licenses.png.json";
  const record = JSON.parse(readFileSync(path.join(root, audit), "utf8"));
  file(audit, JSON.stringify({...record, source: "not-reviewed"}));
  assert.match(validateApprovalAudits(root, base).errors.join(" "), /identity mismatch/);
  file(audit, JSON.stringify(record));
  file("candidate-results/licenses-compact/licenses-actual.png", "wrong bytes");
  assert.match(validateApprovalAudits(root, base).errors.join(" "), /SHA256 did not match/);
}));


test("PR #227 approves only six exact reviewed settings pairs for the reviewed base", () => {
  const base = "22c40efc2aac97135ce75a1c77c015b88f81975b";
  const folder = new URL("../docs/reviews/2027-01-02-settings-sponsor-visual/", import.meta.url);
  const data = JSON.parse(readFileSync(new URL("pairs.json", folder), "utf8"));
  const states = ["compact/all-pages.spec.ts/settings-android-fixture.png","compact/all-pages.spec.ts/settings-dark-large.png","compact/all-pages.spec.ts/settings.png","phone/all-pages.spec.ts/settings-android-fixture.png","phone/all-pages.spec.ts/settings-dark-large.png","phone/all-pages.spec.ts/settings.png"];
  assert.deepEqual(activeApprovalStates(base), states);
  assert.deepEqual(data.pairs.map(pair => pair.state), states);
  for (const pair of data.pairs) {
    const before = readFileSync(new URL(pair.stem + "-before.png", folder));
    const after = readFileSync(new URL(pair.stem + "-after.png", folder));
    assert.deepEqual(approvalFor(base, pair.state), {before: pair.before, after: pair.after});
    assert.equal(matchesPair(approvalFor(base, pair.state), before, after), true);
    assert.equal(matchesPair(approvalFor(base, pair.state), before, Buffer.concat([after, Buffer.from([0])])), false);
    assert.equal(approvalFor(otherBase, pair.state), undefined);
    assert.equal(approvalFor(APPROVED_BASE, pair.state), undefined);
    assert.equal(approvalFor("1fdb5b637125906637c0576e908ee6bb6d6ab275", pair.state), undefined);
  }
  assert.equal(approvalFor(base, "phone/all-pages.spec.ts/licenses.png"), undefined);
  assert.equal(approvalFor(base, "constructor"), undefined);
});

test("PR #227 exact six comparator audits pass and tampered evidence fails closed", () => fixture((root, file) => {
  const base = "22c40efc2aac97135ce75a1c77c015b88f81975b";
  const folder = new URL("../docs/reviews/2027-01-02-settings-sponsor-visual/", import.meta.url);
  const data = JSON.parse(readFileSync(new URL("pairs.json", folder), "utf8"));
  for (const pair of data.pairs) {
    const [device] = pair.state.split("/");
    const name = path.posix.basename(pair.state, ".png");
    const output = "candidate-results/sponsor-" + device + "/" + name;
    const before = readFileSync(new URL(pair.stem + "-before.png", folder));
    const after = readFileSync(new URL(pair.stem + "-after.png", folder));
    const diffBytes = readFileSync(new URL(pair.stem + "-diff.png", folder));
    file("expected/" + pair.state, before);
    const actual = file(output + "-actual.png", after);
    const expected = file(output + "-expected.png", before);
    const diff = file(output + "-diff.png", diffBytes);
    acceptApprovedComparison({results: root, base, state: pair.state, actual, expected, diff});
  }
  const result = validateApprovalAudits(root, base);
  assert.equal(result.records.length, 6);
  assert.deepEqual(result.errors, []);
  file("candidate-results/sponsor-phone/settings-actual.png", "tampered");
  assert.match(validateApprovalAudits(root, base).errors.join(" "), /SHA256 did not match/);
}));

test("PR #229 approves only eight explicitly reviewed byte-exact pairs for its own base", () => {
  const base = "c9cec922197c117da65da9d74accf3c4b26c1fc2";
  const data = JSON.parse(readFileSync(new URL("../docs/reviews/2027-01-02-sponsor-app-info-visual/pairs.json", import.meta.url), "utf8"));
  const states = [
    "compact/all-pages.spec.ts/about.png",
    "compact/all-pages.spec.ts/settings-android-fixture.png",
    "compact/all-pages.spec.ts/settings-dark-large.png",
    "compact/all-pages.spec.ts/settings.png",
    "phone/all-pages.spec.ts/about.png",
    "phone/all-pages.spec.ts/settings-android-fixture.png",
    "phone/all-pages.spec.ts/settings-dark-large.png",
    "phone/all-pages.spec.ts/settings.png",
  ];
  assert.equal(data.base, base);
  assert.equal(data.artifactId, 18439315663);
  assert.deepEqual(activeApprovalStates(base), states);
  assert.deepEqual(data.records.map(pair => pair.state), states);
  for (const pair of data.records) {
    assert.deepEqual(approvalFor(base, pair.state), {before: pair.baseSha256, after: pair.candidateSha256});
    assert.equal(matchesPair(approvalFor(base, pair.state), Buffer.from("tampered before"), Buffer.from("tampered after")), false);
    assert.equal(approvalFor(otherBase, pair.state), undefined);
    assert.equal(approvalFor(APPROVED_BASE, pair.state), undefined);
  }
  assert.equal(approvalFor(base, "phone/all-pages.spec.ts/licenses.png"), undefined);
  assert.equal(approvalFor(base, "constructor"), undefined);
  fixture(root => {
    const missing = validateApprovalAudits(root, base);
    assert.equal(missing.records.length, 0);
    assert.equal(missing.errors.length, 8);
  });
});
