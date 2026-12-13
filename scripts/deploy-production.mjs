import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { accessSync, constants, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { hostname, homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { finishAttempt, markActiveAttempt, pruneReleaseAttempts } from './deploy-release-retention.mjs';

// The runner has its own protected configuration. Never load another app's env.
const revision = process.argv[2];
assert(/^[a-f0-9]{40}$/.test(revision ?? ''), 'Expected a full committed revision');
assert(process.platform === 'linux', 'Production deployment requires Linux');
assert(process.env.GITHUB_REPOSITORY === 'gordo-v1su4/pindeck', 'Wrong repository');
assert(process.env.GITHUB_REF === 'refs/heads/main', 'Deploy only main');
const configFile = join(homedir(), '.config/pindeck/production-deploy.json');
function privateFile(path) {
  assert(isAbsolute(path), 'Private configuration paths must be absolute');
  const info = statSync(path);
  assert(info.isFile() && (info.mode & 0o077) === 0, `Restrict permissions to 0600: ${path}`);
  assert([0, process.getuid()].includes(info.uid), `Unexpected configuration owner: ${path}`);
  return readFileSync(path, 'utf8');
}
const config = JSON.parse(privateFile(configFile));
assert(config.expectedHostname === hostname(), 'Runner is on the wrong host');
assert(isAbsolute(config.releaseRoot) && config.releaseRoot.endsWith('/pindeck-releases'), 'Use a dedicated pindeck-releases directory');
assert(/^[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.-]+$/.test(config.hostingerSshTarget), 'Invalid SSH target');
assert(/^\/[a-zA-Z0-9_./-]+\/pindeck-frontend$/.test(config.hostingerDirectory) && !config.hostingerDirectory.includes('..'), 'Use the dedicated Pindeck frontend directory');
privateFile(config.hostingerIdentityFile);
assert(isAbsolute(config.hostingerKnownHostsFile), 'Expected an absolute known_hosts path');
accessSync(config.hostingerKnownHostsFile, constants.R_OK);
const deployment = parseEnv(privateFile(config.deployEnvFile));
assert(!deployment.CONVEX_DEPLOYMENT, 'Do not configure a cloud Convex deployment');
const publicEnv = {
  VITE_CONVEX_URL: deployment.PINDECK_CONVEX_API_URL || deployment.VITE_CONVEX_URL,
  VITE_CONVEX_SITE_URL: deployment.PINDECK_CONVEX_SITE_URL || deployment.VITE_CONVEX_SITE_URL,
};
if (deployment.VITE_PINTEREST_INGEST_BASE_URL) {
  publicEnv.VITE_PINTEREST_INGEST_BASE_URL = deployment.VITE_PINTEREST_INGEST_BASE_URL;
}
const backendEnv = {
  ...publicEnv,
  CONVEX_SELF_HOSTED_URL: deployment.CONVEX_SELF_HOSTED_URL,
  CONVEX_SELF_HOSTED_ADMIN_KEY: deployment.PINDECK_CONVEX_SELF_HOSTED_ADMIN_KEY || deployment.CONVEX_SELF_HOSTED_ADMIN_KEY,
};
assert(backendEnv.CONVEX_SELF_HOSTED_ADMIN_KEY, 'Pindeck Convex admin key is unavailable');
const frontend = new URL(config.frontendUrl);
assert(frontend.protocol === 'https:' && frontend.pathname === '/' && !frontend.username && !frontend.password && !frontend.search && !frontend.hash, 'Expected a public HTTPS frontend origin');
for (const path of [config.triggerDeployEnvFile, join(config.triggerStackDirectory, '.env')]) {
  accessSync(path, constants.R_OK);
}
// Mask runtime secrets before any deployment tool emits output.
function mask(value) {
  for (const line of value.split(/\r?\n/).filter(Boolean)) {
    process.stdout.write(`::add-mask::${line.replaceAll('%', '%25').replaceAll('\r', '%0D')}\n`);
  }
}
mask(backendEnv.CONVEX_SELF_HOSTED_ADMIN_KEY);
for (const path of [config.triggerDeployEnvFile, join(config.triggerStackDirectory, '.env')]) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) {
    if (/TOKEN|PASSWORD|SECRET|KEY/i.test(key) && value) mask(value);
  }
}
// Build/test processes receive public settings only, not deployment credentials.
const baseEnv = Object.fromEntries(['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
baseEnv.CI = 'true';
function run(command, args, { env = {}, ...options } = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options, env: { ...baseEnv, ...env } });
  assert(result.status === 0, `${command} failed${result.error ? `: ${result.error.message}` : ''}`);
  return result.stdout;
}
function capture(command, args, options = {}) {
  return run(command, args, { ...options, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();
}
assert(capture('git', ['rev-parse', 'HEAD']) === revision, 'Checkout differs from the requested revision');
// GitHub does not guarantee queued-run order. Never redeploy an older main SHA
// after a newer push has already become the branch head.
const latest = capture('git', ['ls-remote', 'https://github.com/gordo-v1su4/pindeck.git', 'refs/heads/main']).split(/\s+/)[0];
if (latest !== revision) {
  console.log('Skipped: main has advanced beyond this workflow revision.');
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, 'Skipped: a newer main commit superseded this run.\n', { flag: 'a' });
  process.exit(0);
}
run('bun', ['--version']);
run('node', ['--version']);
run('docker', ['info', '--format', '{{.ServerVersion}}']);
const sshOptions = ['-i', config.hostingerIdentityFile, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${config.hostingerKnownHostsFile}`, '-o', 'ConnectTimeout=15'];
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
const remote = command => capture('ssh', [...sshOptions, config.hostingerSshTarget, command]);
const directory = quote(config.hostingerDirectory);
// Probe the existing installation before changing any backend or worker.
remote(`set -eu; cd ${directory}; test -f activate.sh; test -L site/current; docker compose -p pindeck-frontend config --quiet`);
const runId = `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
assert(/^\d+-\d+$/.test(runId), 'Expected GitHub run identity');
const release = `${revision}-${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`;
const root = resolve(config.releaseRoot, `${revision}-${runId}`);
pruneReleaseAttempts(config.releaseRoot);
// Each attempt gets an exported snapshot; never git-pull or overwrite /opt/pindeck.
mkdirSync(root, { recursive: false });
markActiveAttempt(root);
const receipt = { revision, runId, release, startedAt: new Date().toISOString(), status: 'running', convex: 'pending', trigger: 'pending', frontend: 'pending' };
const saveReceipt = () => writeFileSync(join(root, 'deployment.json'), JSON.stringify(receipt, null, 2) + '\n');
try {
  saveReceipt();
  const archive = spawnSync('git', ['archive', revision], { maxBuffer: 128 * 1024 * 1024 });
  assert(archive.status === 0, 'Git export failed');
  run('tar', ['-x', '-C', root], { input: archive.stdout, stdio: ['pipe', 'inherit', 'inherit'] });
  const inRelease = { cwd: root, env: publicEnv };
  run('bun', ['install', '--frozen-lockfile'], inRelease);
  run('bash', ['scripts/enforce-production-convex.sh'], { cwd: root, env: backendEnv });
  run('bun', ['test'], inRelease);
  run('bun', ['run', 'lint'], inRelease);
  writeFileSync(join(root, 'dist/release.json'), JSON.stringify({ revision, runId, release }) + '\n');
  const tarball = join(root, 'release.tar.gz');
  run('tar', ['-czf', tarball, '-C', join(root, 'dist'), '.']);
  run('bun', ['run', 'deploy:convex', '--yes'], { cwd: root, env: backendEnv });
  receipt.convex = 'deployed'; saveReceipt();
  const convexHealth = await fetch(new URL('/version', backendEnv.CONVEX_SELF_HOSTED_URL), { signal: AbortSignal.timeout(10000) });
  assert(convexHealth.ok, 'Convex health check failed after deployment');
  run('bun', ['run', 'trigger:deploy'], { cwd: root, env: {
    ...publicEnv,
    PINDECK_TRIGGER_DEPLOY_ENV: config.triggerDeployEnvFile,
    TRIGGER_STACK_DIR: config.triggerStackDirectory,
  } });
  receipt.trigger = 'deployed'; saveReceipt();
  const previous = remote(`set -eu; cd ${directory}; readlink site/current`);
  assert(/^releases\/[0-9a-f]{7,40}-[0-9]{8}T[0-9]{6}Z$/.test(previous), 'Unexpected previous release; cannot safely roll back');
  receipt.previousFrontend = previous; saveReceipt();
  const upload = `release-${release}.tar.gz`;
  run('scp', [...sshOptions, tarball, `${config.hostingerSshTarget}:${config.hostingerDirectory}/${upload}`]);
  let activated = false;
  try {
    // Mark before activation: it can switch the symlink then fail its health check.
    activated = true;
    remote(`set -eu; cd ${directory}; mv ${quote(upload)} release.tar.gz; bash activate.sh ${quote(release)}`);
    let verified = false;
    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        const url = new URL('release.json', frontend);
        url.searchParams.set('run', runId);
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        assert(response.ok, 'Public release receipt is unavailable');
        assert((await response.json()).revision === revision, 'Public release differs from the pushed commit');
        const page = await fetch(frontend, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        assert(page.ok, 'Public frontend is unavailable');
        verified = true; break;
      } catch {
        if (attempt < 11) await new Promise(resolveWait => setTimeout(resolveWait, 5000));
      }
    }
    assert(verified, 'Public frontend verification failed');
    receipt.frontend = 'verified'; saveReceipt();
  } catch (error) {
    if (activated) {
      const rollbackLink = `site/current.rollback-${runId}`;
      remote(`set -eu; cd ${directory}; ln -s ${quote(previous)} ${quote(rollbackLink)}; mv -Tf ${quote(rollbackLink)} site/current; docker compose -p pindeck-frontend up -d; curl -fsS http://127.0.0.1:18094/healthz >/dev/null`);
      receipt.frontend = 'rolled-back'; saveReceipt();
    }
    throw error;
  }
  receipt.status = 'succeeded';
  receipt.completedAt = new Date().toISOString();
  saveReceipt();
} catch (error) {
  receipt.status = 'failed';
  receipt.completedAt = new Date().toISOString();
  saveReceipt();
  if (process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `Pindeck deployment failed.\n\n\`\`\`json\n${JSON.stringify(receipt, null, 2)}\n\`\`\`\n\nConvex and Trigger are separate releases; successful backend/worker changes are not automatically reverted.\n`, { flag: 'a' });
  }
  throw error;
} finally {
  finishAttempt(root);
  pruneReleaseAttempts(config.releaseRoot);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, `Pindeck deployed and verified.\n\n\`\`\`json\n${JSON.stringify(receipt, null, 2)}\n\`\`\`\n`, { flag: 'a' });
}
console.log(JSON.stringify(receipt));
