---
name: "hermes-implement"
description: "Hand a spec-kit plan or tasks.md to the free Hermes agent to implement, then verify the result and open a PR to dev. Use instead of implementing yourself when a feature's spec/plan/tasks are ready, to save Claude tokens."
argument-hint: "<docs/specs/NNN-feature/tasks.md | plan.md | feature dir>"
user-invocable: true
disable-model-invocation: false
---

## Input

```text
$ARGUMENTS
```

## Purpose

The point of this skill is to spend as few Claude tokens as possible. Hermes (profile `spec-kit`, OpenRouter model `nvidia/nemotron-3-ultra-550b-a55b:free`) writes the code. You only start it, read its short report, and review the final diff once. Do not write feature code yourself, and do not open `hermes.log`, `prompt.txt` or the full check logs unless a short excerpt is not enough to describe a problem.

The runner is `.claude/skills/hermes-implement/scripts/run.mjs`. It runs Hermes one-shot with its whole output going to `<git-dir>/hermes-runs/<timestamp>/`, then itself runs `npm run lint`, `npm run typecheck` and `npm test`, scans added lines for comments CONSTITUTION.md §3 forbids, and prints only: Hermes's summary block, PASS/FAIL per check with a short failure excerpt, suspicious comment lines, and the changed file list. Exit code 0 means everything passed.

## Steps

1. **Prepare the branch.** Resolve the argument to a feature folder under `docs/specs/`. Run `git status --short`. If there are uncommitted changes that are not this feature's, stop and ask the user. Otherwise create a work branch from the latest `origin/dev` (`git fetch origin dev && git switch -c feat/<feature-slug> origin/dev`), unless already on this feature's branch.

2. **Run Hermes.** From the repo root, in the background (it can take tens of minutes), and wait for the completion notice instead of polling:
   ```
   node .claude/skills/hermes-implement/scripts/run.mjs <argument>
   ```
   Read only the command's stdout.

3. **Fix loop, at most 3 rounds.** If the exit code is non-zero, or Hermes reported `status: partial|blocked`, write the problems to `<run dir>/issues.md` as short bullets (`file:line: what is wrong and what is expected`), taken from the excerpts the runner printed. Then run, again in the background:
   ```
   node .claude/skills/hermes-implement/scripts/run.mjs <argument> --fix <run dir>/issues.md
   ```
   When a run passes, go to step 4.

4. **Review once.** Stage everything (`git add -A`) so the staged state is your review baseline, then read `git diff --cached -- . ':!package-lock.json' ':!**/tasks.md'` once. Check it against the spec's requirements and the plan (use the parts already in your context; open only the sections you need) and against CONSTITUTION.md: no forbidden comments, layering, tests present for new behavior, no unrelated edits. Collect every issue in one pass and send them in one `--fix` round (it counts toward the cap of 3). After a fix round, review only `git diff` (unstaged: Hermes's new edits since your baseline), then `git add -A` again.

5. **Cap reached.** If problems remain after 3 fix rounds: fix them yourself only if they are small and local; otherwise stop, leave the branch uncommitted, and tell the user what is left and why.

6. **Ship.** When the runner passes and your review is clean, run `node .claude/skills/hermes-implement/scripts/run.mjs --verify-only` one last time, commit (Korean conventional message, e.g. `feat(<scope>): …`), push, and open a PR into `dev` with `gh pr create --base dev`, describing the feature, the spec path, and that the code was implemented by Hermes and reviewed by Claude. Then enable auto-merge with a merge commit (`gh pr merge --auto --merge`); if GitHub refuses because checks already passed, merge it with `gh pr merge --merge`. PRs into `master` stay manual.

7. **Report** in Korean: PR link, number of Hermes rounds, Hermes token usage from the runner's `hermes:` lines, and anything you fixed yourself.

## Settings

Override with environment variables when needed: `HERMES_IMPLEMENT_PROFILE` (default `spec-kit`), `HERMES_IMPLEMENT_MODEL` (default `nvidia/nemotron-3-ultra-550b-a55b:free`), `HERMES_IMPLEMENT_PROVIDER` (default `openrouter`), `HERMES_IMPLEMENT_TIMEOUT_MINUTES` (default 90).
