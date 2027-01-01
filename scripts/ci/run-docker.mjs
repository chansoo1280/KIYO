import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const [mode, flag, ...extra] = process.argv.slice(2);
if (!['test', 'android', 'android-sqlite'].includes(mode) || extra.length || (flag && flag !== '--prebuilt')) {
  console.error('Usage: node scripts/ci/run-docker.mjs <test|android|android-sqlite> [--prebuilt]');
  process.exit(2);
}

function checked(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// Always compare a committed revision. Never include ignored/untracked local secrets,
// the checkout metadata, local node_modules, or production signing credentials.
for (const args of [['diff', '--quiet'], ['diff', '--cached', '--quiet']]) {
  if (spawnSync('git', args, { cwd: root }).status !== 0) {
    console.error('Commit tracked changes before running the CI snapshot (no uncommitted changes are tested).');
    process.exit(2);
  }
}
checked('git', ['rev-parse', 'HEAD']);
const image = 'kiyo-ci:local';
if (!flag) checked('docker', ['build', '--platform', 'linux/amd64', '-t', image, 'scripts/ci/docker']);

const cache = [];
if (process.env.GITHUB_ACTIONS === 'true') {
  const cacheDir = resolve(process.env.RUNNER_TEMP, 'kiyo-ci-cache');
  mkdirSync(cacheDir, { recursive: true });
  cache.push('--mount', `type=bind,source=${cacheDir},target=/cache`,
    '-e', `KIYO_CACHE_OWNER=${process.getuid()}:${process.getgid()}`);
} else {
  cache.push('--mount', 'type=volume,source=kiyo-ci-npm-linux-amd64,target=/cache/npm',
    '--mount', 'type=volume,source=kiyo-ci-gradle-linux-amd64,target=/cache/gradle');
}
const archive = spawn('git', ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'archive', '--format=tar', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
const container = spawn('docker', ['run', '--rm', '-i', '--platform', 'linux/amd64', '-e', 'CI=true', ...cache, image, mode],
  { cwd: root, stdio: ['pipe', 'inherit', 'inherit'] });
archive.stdout.pipe(container.stdin);
container.stdin.on('error', () => archive.kill());
const wait = (child) => new Promise((resolve) => {
  child.on('error', (error) => { console.error(error.message); resolve(1); });
  child.on('close', (code) => resolve(code ?? 1));
});
const [archiveCode, containerCode] = await Promise.all([wait(archive), wait(container)]);
process.exitCode = containerCode || archiveCode;
