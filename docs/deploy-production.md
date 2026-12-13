# Production deployment

Pindeck uses the same main-push/self-hosted-runner pattern as Review Room, with
separate names, folders, configuration and credentials. The workflow is
`.github/workflows/deploy-production.yml`; orchestration is
`scripts/deploy-production.mjs`.

## Status and activation

Active since December 13, 2026. [The first main push](https://github.com/gordo-v1su4/pindeck/actions/runs/49126551567)
deployed Convex, Trigger and the frontend from `53a2f1364763fbd15a1ae2402f366191b63006dd`.
The public `release.json` matched that revision. Guest sign-in, Gallery and
Table loaded live data. GitHub permits only the `main` branch and no tags
in `production-selfhosted`. Manual deployment remains available for recovery.

## Normal releases

Push reviewed changes to `main`, then open the **Deploy Pindeck** Actions run.
The workflow only accepts this repository's `main`, including manual runs.
It exports the exact commit into a new release folder, checks the Pindeck target,
installs frozen dependencies, runs existing tests and type checks, and builds
the frontend before changing production.

It then deploys Convex functions/schema and checks API health, publishes Trigger workers using the
existing worker-host deploy script, uploads only `dist/` to the existing static
frontend container and activates it. Public HTTPS and `release.json` must pass
before GitHub reports success. The run summary records each completed layer.

The Dockerfile does not change per release. Frontend static files are replaced;
Trigger's deploy tool builds its worker image. This does not upgrade Convex or
Trigger platform containers, restart App VM, or touch Review Room.

Documentation is maintained manually in `src/components/docs/` and `docs/`.
In-app documentation ships with the frontend; Markdown stays in the repository.
Mintlify is retired and is not part of this workflow. On December 13, 2026,
its GitHub App was uninstalled account-wide from all 151 repositories at the
owner's request. Removal was verified in GitHub's installed-apps settings.
Historical deployment checks may remain on old commits; the integration no
longer receives new repository events.

## Isolation

| Resource | Pindeck ownership |
| --- | --- |
| Runner and label | `pindeck-app-vm`, `pindeck-production` |
| Runner directory | `~/actions-runner-pindeck` |
| Exported releases | `~/pindeck-releases/<commit>-<run>-<attempt>` |
| Private configuration | `~/.config/pindeck/production-deploy.json` |
| Deployment lock | `~/.config/pindeck/production-deploy.lock` |
| GitHub environment | `production-selfhosted` |
| Frontend container | Existing `pindeck-frontend` |

The existing application checkout and other apps' runners are never updated by
this workflow. Trigger platform infrastructure is shared but only Pindeck's
task project is deployed. Workflow runs serialize without cancelling an active
deployment; a host lock also prevents overlapping local workflow instances.
Runs superseded by a newer main commit skip before checks or production changes.

### App VM release retention

Before creating an attempt and in a `finally` block after success or failure,
`scripts/deploy-release-retention.mjs` prunes only directories matching Pindeck's
`<40-character-sha>-<run>-<attempt>` naming convention in its dedicated release
root. The two newest inactive attempts retain full exports, dependencies, build
output and archives. The twenty newest inactive attempts retain their
`deployment.json` receipts; older inactive attempts are removed entirely.

Active attempts are excluded from both limits. A process marker includes the
Linux process start time, so a reused PID cannot keep an abandoned export alive.
Dead markers and legacy failed exports without a receipt are eligible for cleanup
on the next run; malformed markers receive a two-hour safety window. Symlinked
attempt directories and unrelated folders are never traversed. Receipt creation
and finalization cover export, dependency installation and build failures too.
During a run, disk use is therefore the current active workspace plus at most
two retained inactive workspaces and the small receipt history. This cleanup
does not touch Hostinger's live/rollback assets, other apps or shared Docker/Bun
caches.

## One-time setup on App VM

Use the existing operator account, Docker permissions, GitHub CLI login and
Tailscale SSH routes documented in `proxmox-home`. Requirements: Node 22+,
Bun matching `packageManager` in `package.json`, Docker, SSH/SCP, `flock`,
`curl`, `tar`, `sha256sum`, GitHub CLI and noninteractive sudo for runner service
installation. The existing Trigger CLI exception to Bun remains unchanged.

1. Run `bash scripts/setup-production-runner.sh` from a checkout containing this
   change. The first run creates Pindeck's configuration template and exits.
2. Fill its empty fields from the existing access map. `deployEnvFile` must be
   a protected **Pindeck** BWS-derived environment file; it can reuse the existing
   Pindeck deployment file. Do not use Review Room's backend key. Set the existing
   Hostinger SSH target, identity file and verified `known_hosts` file, plus the
   public frontend origin. Keep backend/hosting URLs in this private config.
3. Verify live BWS records before provisioning derived files; follow
   `proxmox-home/shared/skills/infrastructure-change-capture/SKILL.md`. Reuse
   canonical records and existing runtime copies. If a record actually changes,
   update the homelab inventory and vault index in the same session.
4. Ensure private config, deployment env, Trigger deploy env and SSH identity
   have mode `0600`. Check the Hostinger host fingerprint against the existing
   trusted inventory; do not disable host verification or trust a fresh scan alone.
5. Rerun the setup script. It installs the official checksum-verified Linux x64
   runner in its dedicated directory and registers it **only for Pindeck**.
   An existing runner installation is preserved for operator inspection.
6. In GitHub, create/configure environment `production-selfhosted`, restrict
   deployment branches to `main`, and set its environment URL to the app.
   The runner should appear Online with label `pindeck-production`.
7. Merge this change to `main`, or run the workflow on `main` if already merged.
   Check every stage and open the production app through its normal sign-in and
   Library flow. Confirm the public receipt revision equals the workflow SHA.

No new GitHub-hosted secret store or Tailscale node is needed: the runner uses
the host's existing private network and BWS-derived runtime files. GitHub's
checkout token stays scoped to checkout; it is not persisted in Git config.
Do not paste secret values into workflow YAML, issue comments or job logs.

### Existing credential mappings

| Runtime input | Existing source |
| --- | --- |
| `PINDECK_CONVEX_API_URL` → `VITE_CONVEX_URL` | Same canonical BWS public API record |
| `PINDECK_CONVEX_SITE_URL` → `VITE_CONVEX_SITE_URL` | Same canonical BWS HTTP site record |
| `CONVEX_SELF_HOSTED_URL` | Existing Pindeck deployment target |
| `CONVEX_SELF_HOSTED_ADMIN_KEY` | `PROXMOX_HOME_HOSTINGER_CONVEX_CURRENT_ADMIN_KEY`, verified against the Pindeck Trigger deployment environment |
| Hostinger SSH identity and verified host keys | Existing runtime copy of `HOSTINGER_SERVING_SSH_PRIVATE_KEY` and fingerprint inventory |
| Trigger deploy env | Existing `TRIGGER_SELFHOSTED_PAT` → `TRIGGER_ACCESS_TOKEN` mapping |
| Trigger registry credentials | Existing Trigger stack runtime environment on App VM |
| Optional `VITE_PINTEREST_INGEST_BASE_URL` | Preserve the current frontend configuration when populated |

Builds receive only public frontend settings. The backend key is passed only to
the target check and Convex deploy subprocesses; it is never placed in `dist/`,
the uploaded archive or the Trigger deploy subprocess.

## Failures, retries and recovery

If a run stays Queued, check Pindeck's runner service and label on App VM. An
SSH/BWS failure means access is unavailable, not that a credential is missing:
follow the canonical homelab access and secret lookup runbooks before creating
anything. The job deliberately fails if protected config or verified SSH access
is unavailable; it cannot bootstrap trust from the unconnected Actions job.

Checks/build failures leave all production layers untouched. A Convex or Trigger
failure stops the remaining stages. If frontend activation or public checks
fail, the workflow restores the previous static release and checks origin health.
**Convex and Trigger releases are separate and are not automatically reverted.**
The receipt `deployment.json` in the exported release and the Actions summary
show partial progress. Keep backend/schema changes compatible with the current
frontend during rollout; there is no cross-system atomic transaction.

Use **Re-run failed jobs** after fixing access or a transient failure; each
attempt exports into a new folder. To revert app code, push a reviewed revert
commit to `main`; assess schema/data compatibility first. A direct frontend
rollback follows the existing homelab runbook and retains shared hashed assets.
Do not delete volumes or reinstall another app's runner as a recovery step.
