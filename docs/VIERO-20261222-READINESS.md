> Historical evidence only. Release identifiers, deployment instructions and point-in-time findings below have been superseded. Follow [current operations](namecheap-operations.md).

# VIERO release candidate 20261222-1

**Hold public launch.** This candidate contains incomplete acceptance and must be rebuilt with a new numeric release ID after sign-off. The archive and checksum are in the local ignored directory `out/viero-20261222-1/`. The current Passenger release is `20261218-1`.

## Verified on 22 December 2026

- Strict TLS requests pinned to 198.54.126.125 converged on the HTTPS apex. The homepage and 16 linked assets returned 200. The active Viero sales channel returned DE, EUR, the expected gross customer group and Vorkasse as the active default. Redis PING succeeded.
- Both German VIERO confirmation templates show `VIERO {{ order.orderNumber }}`. A fresh Flow Builder view showed the VIERO sales-channel condition and separate VIERO and default confirmation actions. This verifies configuration only. No emails were sent.
- The candidate matches that reference for open, matching EUR Vorkasse transactions and suppresses instructions on cancelled orders. Production preview filters unconfigured methods. The currently deployed build predates these fixes.
- The clean build used locked dependencies, no environment files, preview mode and disabled writes. TypeScript, lint, 120 tests, standalone smoke and two-version selection and rollback rehearsal passed. Checkout fixtures cover guest, B2C, pending and approved B2B, review tampering, retry and owned confirmation. Mocked worker tests cover duplicate reservation and uncertain outcomes. These results do not establish end-to-end staging acceptance.

## Before release

1. **Closed after the production restart.** The active Next.js Passenger process for release 20261218-1 has nonempty VIERO_TRANSFER_RECIPIENT, VIERO_TRANSFER_IBAN and VIERO_TRANSFER_BIC. All three match saved Selector settings. The IBAN checksum and BIC format passed. No bank values retained. This closes runtime provisioning only. Compare the rendered test confirmation with the approved payment reference and account during isolated acceptance. Keep invoice false and provider IDs unset.
2. Follow VIERO-CUSTOMER-LAUNCH.md with isolated Shopware, a separate Redis database, a mail sink and disabled fulfillment. Test all four account states and prove unauthorized methods are rejected on the backend. Reconcile one order per review after double-submit, timeout and worker restart. Verify both email formats, recipient, total, reference, recovery and no cross-channel mail. Verify stock, tax, shipping, invoice documents and fulfillment in isolation. Record mobile and legal sign-off.
3. Export DNS, back up Shopware and check restore access. Verify Oberflaechenwelt isolation, preserve the current release and confirm the old origin remains usable. Record each passed gate in config/launch-acceptance.json. Run npm run release:check -- --online with the intended environment in a clean trusted checkout. Rebuild on Linux x64 Node 24 with no secrets. Run the test, lint, typecheck, build, rollback rehearsal and standalone smoke steps of the reviewed production workflow. Verify the archive checksum and absence of .env files. Do not use the published preview-only workflow.
4. Stage the newly approved artifact under viero-production only. Confirm current and previous links and test using the pinned Namecheap IP with the safety flags unchanged. After explicit launch authorization, verify final settings with npm run release:check -- --online --activation and verify runtime before changing only the apex and www records. Leave Shopware and mail routing intact.

## Rollback

Before any deployment, record the current link and back up the runtime configuration privately. If checks fail, keep or restore preview mode, launch approval false, staging writes false and invoice false. Restart production only. For a version rollback verify previous resolves to the recorded known-good build and use the guarded rollback in the operations runbook. Confirm current and the startup wrapper, HTTPS routing, noindex and backend access. If traffic was switched, restore apex and www from the export and check both authoritative servers. Keep both origins reachable. Reconcile uncertain submissions in Shopware and Redis before retrying. Never roll back order data or clear reservations.

## Archive verification

SHA-256 `79c2e8da6a60534311479f8684ddb931a91a829ad674838daacd19f94e669059` matched on Namecheap. A private loopback run of the unpacked candidate passed on Node 24.24.0 with Linux sharp 0.35.5 loaded. GNU tar ignored macOS provenance metadata. The temporary server copy was removed and the production link stayed on 20261218-1.

## Staging discovery

Both existing Namecheap apps bind the production Viero channel. No Shopware installation appeared in the Namecheap account inventory. ALL-INKL wildcard DNS resolves staging-like names to the shared production IP. None of the candidate names tested provided verified HTTPS. ALL-INKL MembersArea shows two viero subaccounts without assigned domains. Their site directories and database assignments remain unverified. Neither account is cleared for writes.

Check the site directory, database, queue workers, mail transport and external integrations before reusing a backend. If no isolated instance exists, use a separate installation with synthetic customers, independent database, private origin with trusted TLS, distinct channel and key, separate Redis, captured mail, and disabled external payment, ERP and dispatch. A separate sales channel on the shared database is insufficient. Run the frontend locally or as a separate private application. Leave both existing Passenger bindings untouched.

After establishing isolation run `node --env-file=.env.staging.local scripts/staging-preflight.mjs` with the sandbox URL, key, channel and gross guest group. Keep SHOPWARE_ENVIRONMENT=staging, VIERO_RELEASE_MODE=preview, VIERO_STAGING_WRITES=false and VIERO_LAUNCH_APPROVED=false. Disable both registration exceptions. Set VIERO_INVOICE_VERIFIED=false and leave provider method IDs unset. This checks anonymous context and requires Vorkasse as the only available guest method for the isolated checkout run. It does not grant write access or mark any acceptance gate complete.
