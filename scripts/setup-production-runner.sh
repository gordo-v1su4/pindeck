#!/usr/bin/env bash
set -euo pipefail

# Run as the existing operator on App VM, using its GitHub/Tailscale/BWS access.
# This creates only Pindeck's runner; it never edits a different app's runner.
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo 'Linux x64 required' >&2; exit 1; }
[[ "$EUID" -ne 0 ]] || { echo 'Run as the operator user, not root' >&2; exit 1; }
export PATH="$HOME/.bun/bin:/usr/local/bin:$PATH"
for command in node bun docker gh curl tar sha256sum flock; do command -v "$command" >/dev/null; done
node -e 'if (!require("node:util").parseEnv) process.exit(1)'
docker info >/dev/null
gh auth status >/dev/null
sudo -n true

runner="$HOME/actions-runner-pindeck"
config_dir="$HOME/.config/pindeck"
config="$config_dir/production-deploy.json"
umask 077
mkdir -p "$config_dir" "$HOME/pindeck-releases"
if [[ ! -f "$config" ]]; then
  node --input-type=module - "$config" <<'JS'
import { writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
const home = homedir();
writeFileSync(process.argv[2], JSON.stringify({
  expectedHostname: hostname(),
  releaseRoot: `${home}/pindeck-releases`,
  deployEnvFile: '',
  triggerDeployEnvFile: `${home}/.config/pindeck/trigger-deploy.env`,
  triggerStackDirectory: '/opt/triggerdev/trigger.dev/hosting/docker',
  hostingerSshTarget: '',
  hostingerIdentityFile: '',
  hostingerKnownHostsFile: `${home}/.ssh/known_hosts`,
  hostingerDirectory: '/docker/pindeck-frontend',
  frontendUrl: '',
}, null, 2) + '\n', { mode: 0o600 });
JS
  echo "Created $config. Fill its empty fields using the existing Pindeck/Hostinger access map, then rerun."
  echo 'Use existing BWS-backed credentials; do not copy Review Room Convex credentials.'
  exit 1
fi
node --input-type=module - "$config" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { parseEnv } from 'node:util';
const path = process.argv[2];
assert((statSync(path).mode & 0o077) === 0, 'Configuration must be 0600');
const config = JSON.parse(readFileSync(path, 'utf8'));
assert(config.expectedHostname === hostname(), 'Wrong host');
for (const [key, value] of Object.entries(config)) assert(typeof value === 'string' && value.length > 0, `Configure ${key}`);
for (const path of [config.deployEnvFile, config.hostingerIdentityFile, config.triggerDeployEnvFile]) {
  assert((statSync(path).mode & 0o077) === 0, `Private file must be 0600: ${path}`);
}
const env = parseEnv(readFileSync(config.deployEnvFile, 'utf8'));
assert(env.PINDECK_CONVEX_SELF_HOSTED_ADMIN_KEY || env.CONVEX_SELF_HOSTED_ADMIN_KEY, 'Pindeck admin key unavailable');
assert(env.PINDECK_CONVEX_API_URL || env.VITE_CONVEX_URL, 'Pindeck public URL unavailable');
assert(env.PINDECK_CONVEX_SITE_URL || env.VITE_CONVEX_SITE_URL, 'Pindeck HTTP site URL unavailable');
JS
if [[ -e "$runner/.runner" ]]; then
  echo "Pindeck runner already configured at $runner; inspect its service rather than replacing it."
  exit 0
fi
[[ ! -e "$runner" ]] || { echo "Existing $runner is not configured; inspect before continuing." >&2; exit 1; }
mkdir "$runner"
cd "$runner"
# Select the official Linux x64 release and require GitHub's SHA-256 digest.
asset="$(gh api repos/actions/runner/releases/latest --jq '.assets[] | select(.name | test("^actions-runner-linux-x64-.*\\.tar\\.gz$")) | [.browser_download_url, .digest] | @tsv')"
IFS=$'\t' read -r download digest <<< "$asset"
[[ "$download" == https://github.com/actions/runner/releases/download/* && "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || {
  echo 'Official runner download/checksum unavailable; no runner registered.' >&2; exit 1;
}
curl --fail --location --retry 2 "$download" -o runner.tar.gz
printf '%s  runner.tar.gz\n' "${digest#sha256:}" | sha256sum --check -
tar -xzf runner.tar.gz
rm runner.tar.gz
# Registration token stays in this process; no persistent GitHub token is saved.
registration="$(gh api --method POST repos/gordo-v1su4/pindeck/actions/runners/registration-token --jq .token)"
trap 'unset registration' EXIT
./config.sh --unattended --url https://github.com/gordo-v1su4/pindeck \
  --token "$registration" --name pindeck-app-vm --labels pindeck-production --work _work
unset registration
sudo -n ./svc.sh install "$USER"
sudo -n ./svc.sh start
sudo -n ./svc.sh status
echo 'Pindeck runner installed. Restrict production-selfhosted to main, then run the deployment workflow on main.'
