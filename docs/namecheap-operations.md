# Restricted Namecheap releases

Use this runbook for Passenger deployments before public activation. It supersedes the hosting assumptions in JANUARY-RELEASE.md. No DNS or launch changes are part of promotion.

In Deploy Viero to Namecheap choose main, production and build. After success run one command from this checkout, substituting the run ID and attempt.

```sh
bash scripts/namecheap-local.sh RUN_ID-ATTEMPT
```

Append `--check` for read-only preflight. Use `bash scripts/namecheap-local.sh inspect` for runtime checks alone. A release ID is immutable. Use a fresh build for another deployment.

The workstation needs authenticated gh with Actions and contents read access, Python 3, shasum and OpenSSH with the verified [198.54.126.125]:21098 host key and ~/.ssh/viero_namecheap_deploy. Verify key changes through the hosting account before updating known_hosts. Never trust a scan alone. Production environment secrets override repository secrets of the same name. The environment supplies host, port and known hosts. User and SSH key fall back to repository secrets. Hosted runner TCP timeouts happen before authentication. Local promotion avoids runner ingress rules.

The command requires the successful main workflow at the current main SHA, matching attempt, production build log and unexpired artifact. It validates paths and checksum locally and verifies bytes again under the server lock. Only use the local entry point. The transaction trusts the digest of the locally validated archive. Keep preview separate. Never run the legacy release helper directly against production.

The production Node 24 worker must be unique, owned by this account and running from current. Inspection warms the pinned TLS origin, requires noindex and checks preview mode, disabled activation, Shopware and Redis. Unavailable or ambiguous runtime evidence blocks promotion. Redis PING does not verify durability, eviction policy or order handling.

Inspect ~/viero-production/deployment.log for the release, commit, digest and result. An ordinary failure after switching restores both links and requests a CloudLinux restart for viero-production in addition to touching tmp/restart.txt. A host crash or SIGKILL can prevent recovery. On ROLLBACK_FAILED inspect both links and the log before further changes. Preserve all releases and review tmp/upload.* storage periodically. No environment files are installed.

For a deliberate rollback use `bash scripts/namecheap-local.sh rollback PREVIOUS_ID`. The ID must match previous under lock. This recovery path can run with an unhealthy current worker. It applies the same post-switch checks.

From a trusted checkout of main, dispatch the build with `gh workflow run deploy-namecheap.yml --ref main -f target=production -f operation=build`. Use the successful run ID and attempt. The local command retries interrupted uploads three times and rechecks main before selection. If interrupted earlier, rerun with the same ID while main is unchanged. Check current first after an uncertain connection loss. Never retry a release that is already current or previous. Redis configuration flags marked unavailable require separate provider evidence before launch.
