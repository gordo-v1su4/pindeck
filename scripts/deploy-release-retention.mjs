import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FULL_ATTEMPTS = 2;
export const RECEIPTS = 20;
const attemptName = /^[a-f0-9]{40}-[0-9]+-[0-9]+$/;
const markerName = '.deploy-active.json';

// Linux process start ticks prevent a recycled PID from pinning an old export.
function processStart(pid) {
  return readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').at(-1).split(' ')[19];
}

export function markActiveAttempt(directory) {
  writeFileSync(join(directory, markerName), JSON.stringify({ pid: process.pid, start: processStart(process.pid) }), { mode: 0o600, flag: 'wx' });
}

export function finishAttempt(directory) {
  rmSync(join(directory, markerName), { force: true });
}

function isActive(directory) {
  const path = join(directory, markerName);
  try {
    const marker = JSON.parse(readFileSync(path, 'utf8'));
    if (!Number.isSafeInteger(marker.pid) || marker.pid <= 0 || typeof marker.start !== 'string') throw new Error('Invalid marker');
    try {
      return processStart(marker.pid) === marker.start;
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ESRCH') return false;
      return true; // An unreadable live process must not lose its workspace.
    }
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    // Protect an interrupted marker write briefly, then reclaim abandoned work.
    return Date.now() - lstatSync(path).mtimeMs < 2 * 60 * 60 * 1000;
  }
}

export function pruneReleaseAttempts(releaseRoot) {
  const rootInfo = lstatSync(releaseRoot);
  assert(rootInfo.isDirectory() && !rootInfo.isSymbolicLink(), 'Release root must be a real directory');
  const inactive = [];
  for (const entry of readdirSync(releaseRoot, { withFileTypes: true })) {
    // Never traverse symlinks or touch other folders in the shared host.
    if (!entry.isDirectory() || !attemptName.test(entry.name)) continue;
    const directory = join(releaseRoot, entry.name);
    if (isActive(directory)) continue;
    const info = lstatSync(directory);
    let time = info.mtimeMs;
    try {
      const receipt = JSON.parse(readFileSync(join(directory, 'deployment.json'), 'utf8'));
      time = Date.parse(receipt.startedAt) || time;
    } catch { /* Legacy failed exports can have no receipt. */ }
    inactive.push({ directory, name: entry.name, time });
  }
  inactive.sort((a, b) => b.time - a.time || b.name.localeCompare(a.name));
  for (const [index, attempt] of inactive.entries()) {
    // Recheck immediately before removing anything, even under the host lock.
    if (isActive(attempt.directory)) continue;
    if (index >= RECEIPTS) {
      rmSync(attempt.directory, { recursive: true });
    } else if (index >= FULL_ATTEMPTS) {
      for (const entry of readdirSync(attempt.directory)) {
        if (entry === 'deployment.json') continue;
        rmSync(join(attempt.directory, entry), { recursive: true, force: true });
      }
    }
  }
}
