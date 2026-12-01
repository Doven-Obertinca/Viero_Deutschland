# January 2027 release preparation

Status: prepared locally; **no deployment, DNS change or public activation**. Hosting is undecided. Card payments are required for the first release; the owner will identify the provider. No date-triggered task or auto-deploy workflow exists.

## What is prepared

- `VIERO_RELEASE_MODE=preview` is the default even when the variable is missing. January arriving does not change it.
- A production-built preview requires HTTP Basic credentials on all routes, including assets and server-action requests. Missing credentials return 503; missing/wrong authentication returns 401. Use HTTPS on a real host; loopback HTTP is for local checks only. The current public Shopware website is unaffected by local changes.
- Preview responses have noindex and private/no-store headers; robots disallows crawling and the sitemap is empty. The preview banner explains that checkout is unavailable.
- The Store API transport permits known catalog/account reads and browser cart/session operations. Real order placement, payment initiation, registration and address writes are blocked in preview. Native enquiry delivery is also blocked. Reviewers may browse the actual catalog and use existing customer login/cart; this is not an offline catalog copy.
- Isolated staging writes require all four staging settings in `.env.example`, a distinct channel ID, and a live context matching that ID before non-session writes. The known production Viero, Oberflaechenwelt and Headless channel IDs are explicitly rejected for staging writes. An environment label alone is insufficient. Staging Shopware, mail sinks and payment sandbox are still to be provisioned.
- Live mode requires both explicit mode/approval variables and a server time on or after **1 January 2027 at 00:00 Europe/Berlin**. Orders verify the real Viero channel before dispatch. This is an earliest date, not a scheduled release.
- Production order/payment submissions require shared Redis REST storage. An atomic reservation prevents different workers from submitting the same review twice. Uncertain reservations and confirmed order records do not expire and require manual reconciliation/retention. Confirmed payment redirects expire after 30 minutes, preserving the existing retry window; expired provider URLs and subsequent retries must be tested with the chosen provider. Do not configure eviction or flush these keys. A new review/cart or direct API access still requires Shopware's backend protection; this is not universal backend idempotency.
- Docker/standalone packaging and a validation-only GitHub workflow are included. Neither deploys anything. `.env` files are excluded from the Docker context.

## Local production preview

Keep the existing `.env.local` API key private. Fill the environment variables from `.env.example` in a local, ignored file. Choose a unique preview password of at least 20 characters. Do not put credentials in this document, source control or chat.

Build using the intended future preview HTTPS origin:

```sh
SITE_URL=https://preview.example.com npm run build
```

For loopback-only inspection, run the built application with the same SITE_URL, preview mode and preview credentials, using `npm run start -- --hostname 127.0.0.1 --port 3101`. `next start` loads `.env.local`. An ordinary browser visit to `http://127.0.0.1:3101` then prompts for the preview credentials. HTTPS production-origin configuration is still needed even for this production-build test; generated canonical URLs will refer to that configured origin. Stop the local server after inspection. Local development with `npm run dev` stays accessible and has writes blocked by default.

For a future Docker host:

```sh
docker build --build-arg SITE_URL=https://preview.example.com -t viero-prelaunch .
docker run --rm --env-file /absolute/path/to/private-runtime.env -p 127.0.0.1:3101:3000 viero-prelaunch
```

The runtime env file must include the same SITE_URL, Shopware credentials, preview credentials and `VIERO_RELEASE_MODE=preview`. The image builds without Shopware secrets; dynamic catalog requests occur at runtime. Never publish an image built from an unreviewed local build directory. Docker execution is a packaging option, not a hosting decision.

## Remaining account/service configuration

| Item                      | Required before launch                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosting                   | Choose a server-capable Next.js host; configure private preview, final origin, secrets, logs and rollback. No hosting account has been connected.                                                                                                                                                            |
| Shopware route            | Preserve a reachable backend when Viero's public domain serves Next.js. Retain API, media/downloads, admin, native account and CMS-form routes plus provider callbacks. Verify all email links and plugin paths on the chosen topology. Changing DNS alone will break the current same-domain API URL.       |
| Staging                   | Isolate database, mail delivery, payments and fulfillment before test purchases. Use staging channel key/ID, not Viero's live channel.                                                                                                                                                                       |
| Redis                     | Supply `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for a persistent no-eviction database. Separate staging/production databases. Restrict access; store secrets in the eventual host's secret manager. No service account has been created.                                                      |
| Vorkasse                  | Verify and configure recipient, IBAN, optional BIC; match the Shopware email and admin settings. No bank data has been invented.                                                                                                                                                                             |
| Card provider             | Owner identifies provider. Verify its official Shopware 6.6-compatible integration and merchant account, hosted headless redirect support, sandbox/production credentials, HTTPS returns/callbacks, method assignment and `SHOPWARE_CREDIT_CARD_METHOD_ID`. Do not copy card credentials into frontend code. |
| Invoice/business approval | Verify Shopware backend enforcement for unapproved accounts and first-order invoice attempts, including direct API calls and post-order method changes. Frontend restrictions alone are insufficient.                                                                                                        |
| Fulfillment               | Check stock/backorders, package weights, DHL charges, tax, invoice generation, order emails, admin processing and dispatch. An order does not automatically purchase a DHL label in this application.                                                                                                        |

## Acceptance and release control

The acceptance matrix is in `SHOPWARE-GO-LIVE-AUDIT.md`. `config/launch-acceptance.json` deliberately starts with every business acceptance check false. After exercising each case against staging, add a non-sensitive evidence reference and set only verified checks true. Keep customer/order details in restricted operational records.

```sh
npm run typecheck
npm run lint
npm test
SITE_URL=https://preview.viero.invalid npm run build
npm run release:smoke
npm run release:check
npm run release:check -- --online
```

`release:check` is read-only and exits nonzero while environment values or acceptance evidence are missing. `--online` reads Shopware context and card-method availability; it creates no order and sends no email. It does not validate provider credentials or Redis persistence. Evidence checkmarks are declarations that must be supported by actual testing, not substitutes for it.

`release:smoke` starts the built app on loopback with temporary test-only authentication, verifies HTTP protection and crawler restrictions, then stops it. It makes no Shopware writes. The local `.env.local` is set to preview with approval false, the verified Viero channel ID and a generated preview password; it remains git-ignored. Use a protected secret manager when hosting is selected.

The reserved `preview.viero.invalid` origin is for local build checks only. Replace it with the real HTTPS preview origin when hosting is chosen; set the actual production origin before the release build. Docker can be built with `docker build --build-arg SITE_URL=https://preview.viero.invalid -t viero-preview .`; supply the real environment securely at runtime. Docker execution itself still needs validation on the selected host.

## Final activation — January, after acceptance

1. Select the reviewed build, back up Shopware and record the old DNS/proxy targets. Confirm Oberflaechenwelt is excluded from all routing changes.
2. With hosting selected and every acceptance item verified, stage the production environment and backend routing. Keep the candidate private. Confirm preview credentials cannot leak through caching and verify registration/recovery email destinations.
3. In January, after the owner explicitly requests release, set `VIERO_RELEASE_MODE=live` and `VIERO_LAUNCH_APPROVED=true` in the candidate environment. Run `npm run release:check -- --online --activation` with that environment loaded. This command checks and reports; it never activates or deploys anything.
4. Promote the reviewed candidate using the chosen host's deployment/promotion control and apply the reviewed Viero routing switch. The actual one-click control depends on the selected hosting platform; it cannot be honestly finalized before that decision. Do not enable automatic branch-to-production publishing.
5. Complete one explicitly authorized low-value live card/order test. Confirm the Viero channel, correct total, provider settlement, email, stock, invoice and dispatch workflow. Verify Oberflaechenwelt remains operational. Monitor failed actions and reconcile ambiguous orders before retrying.

Rollback: restore the recorded Viero proxy/DNS target to the old storefront; set the Next.js candidate back to preview with approval false. Preserve Shopware and Redis records. A frontend rollback must not delete existing orders, clear pending payment reservations, change provider callbacks or stop processing orders already received.

## Ambiguous submission reconciliation

If the UI cannot confirm an order/payment, check Shopware and the provider first. Redis keys are `viero:submission:<SHA-256(api-url + ':' + review)>`. Records contain an attempt timestamp/ID or confirmed result, not a customer password. Do not delete pending keys automatically. A trained operator must establish whether the attempt created an order/payment before recovering the result or authorizing a retry. There is intentionally no one-click destructive reset tool. Monitor database capacity because reservations do not auto-expire; establish a retention/reconciliation policy before release.

## Verification on 1 December 2026

- 83 automated tests passed, including mocked multi-worker reservations and unknown-outcome retention. No real Redis service or card provider was contacted by these tests.
- TypeScript, ESLint, production build with a reserved HTTPS preview origin, formatting of new code and `git diff --check` passed.
- The built preview passed loopback HTTP checks: authentication for pages/assets/POST requests, noindex/no-store headers, blocked robots, empty sitemap and production diagnostics returning 404. The smoke-test server was stopped afterwards.
- Read-only release preflight confirmed active live Viero/EUR and correctly reported 14 remaining environment/acceptance requirements, including the absent card method. This expected blocked status prevents claiming launch acceptance prematurely.
- No production settings, DNS, orders, payments, customer records or outgoing emails were changed. No commits were pushed. Docker image execution and host-specific deployment remain unverified.

## References

- [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
- [Redis REST API command transport](https://upstash.com/docs/redis/features/restapi)
- [Shopware API integration](https://developer.shopware.com/docs/guides/development/integrations-api/)
