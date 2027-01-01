import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const projection = workflow.split("\n  visual-pr-comment:\n")[1]?.split("\n  android:\n")[0];
assert.ok(projection, "Expected isolated visual PR comment job");
assert.match(projection, /permissions:\n      pull-requests: write/);
assert.match(projection, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
assert.doesNotMatch(projection, /uses: actions\/(checkout|download-artifact)/);
const script = projection.split("          script: |\n")[1].split("\n").map(line => line.slice(12)).join("\n");
const execute = new (Object.getPrototypeOf(async function(){}).constructor)("github", "context", "core", "process", script);
const base = "b".repeat(40);
const head = "a".repeat(40);
const owner = "example";
const repo = "KIYO";
const marker = "<!-- kiyo-visual-comparison-v1 -->";
const url = "https://github.com/example/KIYO/actions/runs/88/artifacts/123";
const normalEnv = {
  ARTIFACT_ID: "123", ARTIFACT_URL: url, STATUS: "equal", EXPECTED_COUNT: "158", CANDIDATE_COUNT: "158",
  CHANGED_COUNT: "0", APPROVED_COUNT: "0", APPROVED_NAMES: "[]", MISSING_COUNT: "0", ADDED_COUNT: "0", CHANGED_NAMES: "[]",
  BASE_SHA: base, CANDIDATE_SHA: head,
};

function scenario({overrides={},comments=[],fork=false,stale=false,deny=false}={}) {
  const calls = [];
  const warnings = [];
  const context = {
    repo:{owner,repo},runId:88,payload:{repository:{full_name:owner+"/"+repo},pull_request:{
      number:6,head:{sha:head,repo:{full_name:fork?"fork/KIYO":owner+"/"+repo}},base:{sha:base},
    }},
  };
  const github = {
    rest:{pulls:{get:async () => {
      calls.push(["read"]);
      if (deny) throw Object.assign(new Error("Forbidden"),{status:403});
      return {data:{head:{sha:stale?"c".repeat(40):head},base:{sha:base}}};
    }},issues:{
      listComments:()=>{},
      createComment:async value=>calls.push(["create",value]),
      updateComment:async value=>calls.push(["update",value]),
    }},
    paginate:async ()=>{calls.push(["list"]);return comments;},
  };
  return {calls,warnings,run:()=>execute(github,context,{warning:message=>warnings.push(message)},{env:{...normalEnv,...overrides}})};
}

test("same-repo unchanged run creates a short authenticated artifact comment",async()=>{
  const s=scenario();
  await s.run();
  const call=s.calls.find(([kind])=>kind==="create");
  assert.ok(call);
  assert.match(call[1].body,/No changed screens/);
  assert.match(call[1].body,/Changed 0/);
  assert.ok(call[1].body.includes(marker));
  assert.ok(call[1].body.includes(url));
  assert.equal(call[1].issue_number,6);
});

test("changes update only the existing bot marker; injected output is excluded",async()=>{
  const s=scenario({overrides:{STATUS:"different-or-test-failed",CHANGED_COUNT:"2",CHANGED_NAMES:JSON.stringify(["phone/all-pages.spec.ts/account-search.png","x\n[malicious](https://evil.example)"])},comments:[
    {id:9,user:{login:"not-the-bot"},body:marker},
    {id:13,user:{login:"github-actions[bot]"},body:marker},
  ]});
  await s.run();
  const call=s.calls.find(([kind])=>kind==="update");
  assert.ok(call);
  assert.equal(call[1].comment_id,13);
  assert.match(call[1].body,/Changed 2/);
  assert.match(call[1].body,/account-search\.png/);
  assert.doesNotMatch(call[1].body,/evil\.example|malicious/);
  assert.equal(s.calls.filter(([kind])=>kind==="create").length,0);
});

test("fork, untrusted artifact URL and stale runs do not send comments",async()=>{
  for(const options of [{fork:true},{overrides:{ARTIFACT_URL:"https://evil.example"}},{stale:true}]){
    const s=scenario(options);
    await s.run();
    assert.equal(s.calls.filter(([kind])=>kind==="create"||kind==="update").length,0);
  }
});

test("permission-denied PR comment safely leaves the artifact available",async()=>{
  const s=scenario({deny:true});
  await s.run();
  assert.equal(s.calls.filter(([kind])=>kind==="create"||kind==="update").length,0);
  assert.match(s.warnings.join(" "),/unavailable/);
});

test("reviewed exact differences are explicitly separate from unapproved changes",async()=>{
  const s=scenario({overrides:{STATUS:"equal-with-approved-changes",APPROVED_COUNT:"2",APPROVED_NAMES:JSON.stringify(["phone/all-pages.spec.ts/auth-wrong-pin.png","compact/all-pages.spec.ts/auth-wrong-pin.png"])}});
  await s.run();
  const comment=s.calls.find(([kind])=>kind==="create")[1].body;
  assert.match(comment,/Changed 0 · Approved 2/);
  assert.match(comment,/No unapproved changes/);
  assert.match(comment,/Approved exact pair: `phone\/all-pages\.spec\.ts\/auth-wrong-pin\.png`/);
  assert.doesNotMatch(comment,/No changed screens/);
});