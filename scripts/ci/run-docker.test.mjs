import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { spawnSync } from 'node:child_process';

test('CI Docker runner sends committed source only and rejects dirty candidates', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'kiyo-ci-runner-'));
  try {
    mkdirSync(join(dir, 'scripts/ci'), { recursive: true });
    mkdirSync(join(dir, 'bin'));
    cpSync(new URL('run-docker.mjs', import.meta.url), join(dir, 'scripts/ci/run-docker.mjs'));
    writeFileSync(join(dir, '.gitignore'), 'private-vault.txt\nkeystore.properties\nbin/\n');
    writeFileSync(join(dir, 'app.txt'), 'committed\n');
    const git = (...args) => {
      const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    };
    git('init');
    git('config', 'core.autocrlf', 'true');
    git('config', 'core.eol', 'crlf');
    git('add', '.gitignore', 'app.txt', 'scripts');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture');
    writeFileSync(join(dir, 'private-vault.txt'), 'synthetic vault marker');
    writeFileSync(join(dir, 'keystore.properties'), 'synthetic signing marker');
    writeFileSync(join(dir, 'untracked.txt'), 'untracked marker');
    const observed = join(dir, 'bin', 'observed');
    writeFileSync(join(dir, 'bin', 'docker'), '#!/bin/sh\nprintf "%s\n" "$*" >> "$CI_OBSERVED"\n[ "$1" != run ] || (tar -xf - -C bin && od -An -tx1 bin/app.txt >> "$CI_OBSERVED" && find bin -type f | sed "s@^bin/@@" >> "$CI_OBSERVED")\n', { mode: 0o700 });
    const env = { ...process.env, PATH: join(dir, 'bin') + delimiter + process.env.PATH,
      GITHUB_ACTIONS: 'false', CI_OBSERVED: observed };
    const run = (...args) => spawnSync(process.execPath, ['scripts/ci/run-docker.mjs', ...args], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(run('bad-mode').status, 2);
    const result = run('test', '--prebuilt');
    assert.equal(result.status, 0, result.stderr);
    const logged = readFileSync(observed, 'utf8');
    assert.match(logged, /run --rm -i --platform linux\/amd64/);
    assert.match(logged, /kiyo-ci-npm-linux-amd64/);
    assert.match(logged, /app\.txt/);
    assert.match(logged, /63 6f 6d 6d 69 74 74 65 64 0a/);
    assert.doesNotMatch(logged, /64 0d 0a/);
    assert.doesNotMatch(logged, /private-vault\.txt|keystore\.properties|untracked\.txt|^\.git\//m);
    writeFileSync(join(dir, 'app.txt'), 'dirty');
    assert.equal(run('android', '--prebuilt').status, 2);
    assert.equal(readFileSync(observed, 'utf8'), logged);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
