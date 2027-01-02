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
// PR #187: owner approved exact two CI screenshot pairs on 2027-01-02 07:49 KST.
const licenseBase = "1fdb5b637125906637c0576e908ee6bb6d6ab275";
const licenseSource = "https://github.com/chansoo1280/KIYO/actions/runs/53209997430/artifacts/18429218662";
const licenseApproved = Object.freeze({
  "phone/all-pages.spec.ts/licenses.png": Object.freeze({
    before: "d7cbc81142f2a36d5fdf025e0c381ae074b80ac971789b8f53842dd1d28f469b",
    after: "6173874c2988d871c4743a572750bb342a95cdf6c1cc3fc0d857126ce412707a",
  }),
  "compact/all-pages.spec.ts/licenses.png": Object.freeze({
    before: "1953926397349cd15595a0d8ec046123183c36a6548768409a57b879a6740184",
    after: "3fde4d89074730f89562c512bc9e4d4a10113069eaf4bc7249a2744dbb8f8c11",
  }),
});
// PR #227: owner approved these exact six CI screenshot pairs at 08:43 KST, 2027-01-02.
// Permanent evidence commit: 25b0130e182d58261338496859578730661e3680.
const sponsorBase = "22c40efc2aac97135ce75a1c77c015b88f81975b";
const sponsorSource = "https://github.com/chansoo1280/KIYO/actions/runs/53214071176/artifacts/18432410395";
const sponsorApproved = Object.freeze({
  "compact/all-pages.spec.ts/settings-android-fixture.png": Object.freeze({
    before: "bd512ae56f81196dd9430961f6723b0efcb784ee97bf4f00792c54586d985b3f",
    after: "0877e09f8efbf8dd92f39558241d18052e5a3434608010a50e0e9d24415f7c91",
  }),
  "compact/all-pages.spec.ts/settings-dark-large.png": Object.freeze({
    before: "3fccd0c42b08ee652a1e3f5cc44ba06a14d2964b90231e77931428783dadefed",
    after: "9a5752953da5b57bc4db3cee96b12f48230e5f537a597eaa33a0fa2c5a612a54",
  }),
  "compact/all-pages.spec.ts/settings.png": Object.freeze({
    before: "817cc7af48a08476123f01d80c88e3ee7356d66d6e09f000b2e665ef2c113efc",
    after: "190370e3b99c5f7ab26cb2285784b485c57d5222933d7e4c555403cfdceb612f",
  }),
  "phone/all-pages.spec.ts/settings-android-fixture.png": Object.freeze({
    before: "6721f09ab08d14ab9be5fb8300da5a484b93bf9ab89b4e2e2908067258a264b0",
    after: "feee48ce52f862da6c73bf66ba374c8c41f980ebe1c15cc70ec448b89301bfe0",
  }),
  "phone/all-pages.spec.ts/settings-dark-large.png": Object.freeze({
    before: "c06da23912a29ad1f629cc6a6ec2c454fe8ec5b16f91d401935d86fd301ad1f0",
    after: "1bf714d0e59394b44abe315db66b14b2c778942c32a2033ce3f8e195e440e266",
  }),
  "phone/all-pages.spec.ts/settings.png": Object.freeze({
    before: "a9386b1ec8db0dab6b9ebbcd5c870ba7343e1c190c94cf759d4fadc4b41c6471",
    after: "1ce628983fb83de44d2e08072bfbff35185b3c73e7d66b384f105ad8af5bd764",
  }),
});
// PR #229: owner approved these exact eight CI screenshot pairs at 11:04 KST, 2027-01-02.
// Permanent evidence commit: fbc689929b2ccb1831e542218cab87c05314f489.
// Reviewed PR head: fab713142f71af9c5b50f8a4965997934b7d51e8; CI candidate: 3c8f847c701efa6a1f493e0fe05263f24325b0fe.
const sponsorAppInfoBase = "c9cec922197c117da65da9d74accf3c4b26c1fc2";
const sponsorAppInfoSource = "https://github.com/chansoo1280/KIYO/actions/runs/53231363565/artifacts/18439315663";
const sponsorAppInfoApproved = Object.freeze({
  "compact/all-pages.spec.ts/about.png": Object.freeze({
    before: "9bffc84d502541f2ae5e208bea540d484d2a2d42e5712216629b1b3ac82f64ec",
    after: "633b8d132684b031dedd241c245d0b9ce5585896d9464d30341e9500e84525e6",
  }),
  "compact/all-pages.spec.ts/settings-android-fixture.png": Object.freeze({
    before: "0877e09f8efbf8dd92f39558241d18052e5a3434608010a50e0e9d24415f7c91",
    after: "bd512ae56f81196dd9430961f6723b0efcb784ee97bf4f00792c54586d985b3f",
  }),
  "compact/all-pages.spec.ts/settings-dark-large.png": Object.freeze({
    before: "9a5752953da5b57bc4db3cee96b12f48230e5f537a597eaa33a0fa2c5a612a54",
    after: "3fccd0c42b08ee652a1e3f5cc44ba06a14d2964b90231e77931428783dadefed",
  }),
  "compact/all-pages.spec.ts/settings.png": Object.freeze({
    before: "190370e3b99c5f7ab26cb2285784b485c57d5222933d7e4c555403cfdceb612f",
    after: "817cc7af48a08476123f01d80c88e3ee7356d66d6e09f000b2e665ef2c113efc",
  }),
  "phone/all-pages.spec.ts/about.png": Object.freeze({
    before: "da9840f371ab38d135bd22f9e657d4f02bd0faaebd4f1c044d78fa4e39e60525",
    after: "08448d6ee72df4884fba4cc0656831f885ee3a89557c84908973dc18be0bc1a2",
  }),
  "phone/all-pages.spec.ts/settings-android-fixture.png": Object.freeze({
    before: "feee48ce52f862da6c73bf66ba374c8c41f980ebe1c15cc70ec448b89301bfe0",
    after: "6721f09ab08d14ab9be5fb8300da5a484b93bf9ab89b4e2e2908067258a264b0",
  }),
  "phone/all-pages.spec.ts/settings-dark-large.png": Object.freeze({
    before: "1bf714d0e59394b44abe315db66b14b2c778942c32a2033ce3f8e195e440e266",
    after: "c06da23912a29ad1f629cc6a6ec2c454fe8ec5b16f91d401935d86fd301ad1f0",
  }),
  "phone/all-pages.spec.ts/settings.png": Object.freeze({
    before: "1ce628983fb83de44d2e08072bfbff35185b3c73e7d66b384f105ad8af5bd764",
    after: "a9386b1ec8db0dab6b9ebbcd5c870ba7343e1c190c94cf759d4fadc4b41c6471",
  }),
});
const approvalsByBase = Object.freeze({
  [APPROVED_BASE]: Object.freeze({ source: APPROVAL_SOURCE, states: approved }),
  [licenseBase]: Object.freeze({ source: licenseSource, states: licenseApproved }),
  [sponsorBase]: Object.freeze({ source: sponsorSource, states: sponsorApproved }),
  [sponsorAppInfoBase]: Object.freeze({ source: sponsorAppInfoSource, states: sponsorAppInfoApproved }),
});
const approvalSetFor = (base) => Object.hasOwn(approvalsByBase, base) ? approvalsByBase[base] : undefined;
const approvalSourceFor = (base) => approvalSetFor(base)?.source;
export const approvalFor = (base, state) => {
  const states = approvalSetFor(base)?.states;
  return states && Object.hasOwn(states, state) ? states[state] : undefined;
};
export const activeApprovalStates = (base) => Object.keys(approvalSetFor(base)?.states ?? {}).sort();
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
    base, state, before: pair.before, after: pair.after, source: approvalSourceFor(base),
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
      if (record.base !== base || record.state !== state || record.source !== approvalSourceFor(base)) throw new Error("Approval audit identity mismatch");
      const { pair, files } = verifyPair(root, base, state, record);
      const capture = fileInside(root, path.join("candidate-captures", state));
      if (record.before !== pair.before || record.after !== pair.after ||
          sha256(readFileSync(capture)) !== pair.after) throw new Error("Approval audit capture hash mismatch");
      records.push({
        state, before: pair.before, after: pair.after, source: approvalSourceFor(base),
        actual: within(root, files.actual), expected: within(root, files.expected), diff: within(root, files.diff),
      });
    } catch (error) { errors.push(state + ": " + (error instanceof Error ? error.message : "invalid evidence")); }
  }
  return { records, errors };
}
