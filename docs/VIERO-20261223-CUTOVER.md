# VIERO production decision, 23 December 2026

**NO-GO.** No activation, DNS edit or new promotion. GitHub main and successful production build 51278433108-1 match 7ee856c. Passenger previous is 51114443345-1. The local hosting approval postdates the build. Approval is compiled into the application. Changing Passenger variables alone cannot complete this release.

The online check ran from the repository bundle on Namecheap using the current worker and local checklist. Origin, API, channel, submission storage configuration, active VIERO/EUR, a guest method and hosting passed. At that point eight incomplete checks also blocked the aggregate readiness result. Use Passenger for production checks. Local development keeps its preview frontend origin. The ignored candidate is a preview template without secrets.

The earlier checklist had five passed checks and four open. See the latest decision below for the current gates. The current deployment predates the new local order-link redirect and checklist. No production checkout or DNS action is authorized by the bank approval.

## Latest decision, 23 December 2026

**NO-GO. Nine of ten gates passed.** This section supersedes earlier open-item counts and staging observations. The owner deferred selective invoice eligibility. Standard business pricing is approved. Credential rotation remains open. No production changes, live mail, promotion, order activation or DNS edits were performed in this pass.

- Mobile Chromium on isolated staging completed Vorkasse checkout to confirmation for the existing approved-group business fixture (390 px, order 10009, two units, €33.60 net + €6.38 VAT) and guest (375 px, 10010, one unit, €19.99 gross). Unchecked terms prevented business submission. The guest context cookie was HttpOnly. Guest sign-out prevented reopening confirmation. The old heading overflowed by 55 px at 320 and 3 px at 375. Applying the candidate CSS to the guest confirmation gave matching document and viewport widths at 320, 375 and 390. Browser runs used the staging payment fix with CSS injected for the narrow retest. No physical device or final Passenger deployment was tested.
- Local SQL matched customer and primary channel for 10006 through 10010. Anonymous access to 10009 and business access to guest 10008 returned the missing-page view without order details. The second synthetic channel returned 403 for session reuse and zero matching orders for 10009 after independent login as the same business customer. The primary API returned the expected salesChannelId. Candidate code also requires that field for history, confirmation, invoice checks and payment retries.
- MailCatcher messages 7 and 8 matched the VIERO references and totals in plain text and HTML. Gmail metadata for a 27 November VIERO Bestellbestätigung showed mx.google.com SPF, DKIM and DMARC passes aligned to the VIERO From domain for DMARC. This is historical receipt evidence. The isolated sink cannot verify current external transport. Prior recovery evidence below remains applicable. Local standalone preview returned 307 for synthetic order and recovery HEAD requests to the configured Shopware host with private/no-store, no-referrer and noindex. Check again on the restricted promotion.
- The inactive invoice method was still mapped to the primary staging channel and direct PATCH accepted it. Removed only that mapping. A prior selection persisted, so restored the test context to Vorkasse. Repeating the invoice PATCH then returned 400 VIOLATION::ENTITY_DOES_NOT_EXISTS and retained Vorkasse. Check previously selected methods before activation. Preserve the existing production exclusions.
- **Standard business pricing passed.** The owner deferred both special benefits. Business checkout requires a signed-in business account. Registration and private guest access remain available. Orders 10009 and 10010 used the identical SKU and shipping method. Both paid €16.80 net plus €3.19 VAT per unit and €0 standard staging shipping. The approved group retained its net VAT presentation. No business discount or threshold rule was enabled. The quote verifier now defaults to standard prices and shipping. Tests around €1,000 reject both benefits and preserve the separate future policy. All 12 customer-condition checks and typecheck passed after this scope change.
- Before the scope change the local preview build, lint, typecheck and all 143 tests passed. Rebuild after gate changes. Only the approved CI build belongs on Passenger.

### Coordinated rotation before promotion

Rotation authorized by the owner. Scope and outstanding verification follow.

- Shared Shopware database and potential APP_SECRET exposure affect both VIERO and Oberflächenwelt. KAS lists zero cron jobs and one password change form. Before changing anything, inspect effective web and CLI configuration, compiled environment, worker processes, scheduled jobs outside KAS and external consumers. Compare effective secret sources privately. Establish a provider-supported overlapping database login or coordinated switch first. Protect both shops against interruption. Do not rotate unrelated credentials.
- An in-memory comparison matched the VIERO key from local .env.local to the archived VIERO sales channel and both current Namecheap Passenger bindings (viero-frontend and viero-production). The archived SQL contained a literal match only in sales_channel. Vercel lists the protected variable for Preview and Production in viero-deutschland. Its hidden value was not compared. No Store API key reference was found in the repository workflows. Isolated staging has a separate channel and key. Inventory any additional clients before replacement. Replace protected deployment bindings and account for previously built previews. Verify the intended channel from each consumer before sign-off.
- Revoke the exposed ALL-INKL KAS and WebFTP sessions at the provider. A later successful login is insufficient evidence of revocation.

1. Inventory exposed values privately by issuer and consumer. Verify independent recovery access. Invalidate the exposed panel session and replace affected interactive credentials with MFA enabled. Do not copy secrets into evidence.
2. Identify shared consumers before each change. Hold shared Shopware, mail, database or hosting changes for coordinated approval with the Oberflächenwelt operator. Keep both stores on their existing routes. No global method edits.
3. For each affected VIERO-only integration, issue a replacement with minimum scope. Update its private source and dependent runtime or CI settings together in locked preview. Use overlap where supported. For single-key regeneration arrange a maintenance window and recovery access first. Validate only affected consumers, revoke the predecessor and confirm rejection. If validation fails keep preview locked and issue a fresh replacement. Never restore compromised secrets from a snapshot.
4. Record issuer, operator, time, dependent checks and revocation without values. Refresh the encrypted or access-restricted settings backup. Close the rotation gate only after verification. Rebuild, verify the restricted deployment, then use the execution and rollback plan below with separate approval for ordering and DNS.

## Recovery and reservation evidence

The ALL-INKL KAS export and Passenger snapshot are in Doven’s private `~/VIERO-Backups/2026-12-23/` directory, mode 700 with files mode 600. Keep the files out of Git.

- `viero-deutschland.de.txt` contains seven configured records. SHA-256 `514ebf256106bbffe8db22d43c1de7ef8d1a92159576091383cbed14b2187e75`. Both authoritative servers reported serial 2612221134. The export uses a placeholder serial. Compare records before switching and avoid importing the whole zone.
- `passenger-51278433108-1.json.gz` passed SHA-256 payload verification and gzip read-back. The JSON envelope contains a data string and sha256. Parse the verified data privately for 17 active application settings, Node version, base64 startup wrapper and both link targets. Restore settings only to the matching production app in preview. Preserve newer rotated credentials and refresh the snapshot after rotation.
- HTTPS pinned to the old ALL-INKL address returned 200 for the Shopware home, a linked resource and /checkout/cart. The old storefront is independent of Passenger but shares the Shopware backend. No live purchase or traffic switch was performed. Prior Oberflächenwelt isolation and rollback rehearsal evidence retained.
- Upstash production Settings showed Eviction off. [Upstash durable storage](https://upstash.com/docs/redis/features/durability) documents always-on persistence. Offline staging Redis reported appendonly yes and noeviction. Four separate Node workers racing through durableSubmission invoked one synthetic callback. A new process recovered the confirmed result. Timeout and abrupt worker exit each left a nonexpiring reservation that blocked a new process from resubmitting. The test adapted REST calls to redis-cli and removed only synthetic probe keys. No Shopware order was submitted.

## VIERO payment restriction and isolated operations

On 23 December the VIERO sales channel alone was changed in production Shopware. Rechnung and Lastschrift were unassigned, including for the existing VIERO storefront. Global method definitions and other channel assignments were left untouched. The invoice definition still uses Always valid (Default), with switching to invoice after checkout off. Do not reassign it until the eligibility policy in PAYMENT-VERIFICATION.md is enforced and tested. Keep debit unavailable pending authorization verification. Reverting the frontend or DNS does not revert these channel assignments.

After saving and reloading, Vorkasse remained the default. Both full and onlyAvailable Store API lists returned exactly Vorkasse and Direktüberweisung. A disposable anonymous context rejected an explicit invoice selection with HTTP 400 VIOLATION::ENTITY_DOES_NOT_EXISTS and retained Vorkasse. This verifies exclusion, not selective repeat-customer eligibility.

Both production VIERO confirmation formats use the last transaction, restrict bank instructions to the two manual methods and match the supplied recipient, IBAN and BIC. Only Vorkasse adds VIERO before the number. This was a template inspection. No production message was sent.

In network-isolated Shopware, an existing registered test order generated a one-page invoice PDF with matching order number, invoice heading and €19.99 total. The document remains in staging. Separate rollback-only state transitions reached paid then shipped and returned to open/open. Cancellation increased stock from 46 to 47 and reopening returned it to 46. Stock after rollback was 46. No actual shipment or payment occurred. Both active sandbox shipping price rows are zero.

## Transfer approval, DHL and interrupted submission

Doven explicitly approved the current Shopware and Namecheap bank details for customer payments on 23 December. This covers Vorkasse and manual direct transfer only. Keep invoice, card and direct debit in scope and disabled until separately verified.

The sandbox has free shipping only. Disposable German VIERO Store API carts returned the following configured gross DHL prices in EUR with zero cart errors. Each shipping tax matches 19% included VAT after rounding. Net plus total VAT equals gross. No production order was submitted.

| Goods | DHL | VAT in DHL | Net total | Total VAT | Gross total |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 93.01 | 8 | 1.28 | 84.88 | 16.13 | 101.01 |
| 111.53 | 9 | 1.44 | 101.28 | 19.25 | 120.53 |
| 265.93 | 14 | 2.24 | 235.23 | 44.70 | 279.93 |
| 377.46 | 28 | 4.47 | 340.72 | 64.74 | 405.46 |

Several available products had zero stock and closeout disabled. Confirm the intended backorder policy with the operator. No inventory settings were changed.

Four independent processes invoked the repository submitOrderOnce function for one synthetic review against offline AOF Redis via redis-cli. The winning callback used the isolated Shopware Store API for a new guest checkout, then exited after the order POST succeeded and before saving a result. Three peers and a fresh process were blocked. The reservation remained pending without expiry. The isolated database rose from five to six distinct orders, exactly one for this synthetic guest, €19.99 Vorkasse in the expected sandbox channel. One captured message to the guest contained the correct reference and total in both formats. Treat this attempt as placed. Do not retry or remove its reservation. This exercises the submission boundary, not the mobile UI.

Fresh anonymous requests by order ID returned 403 for guest and registered orders. The existing guest deep link rejected an incorrect email and returned only the matching order with correct details. Isolated account recovery sent matching local reset links in plain text and HTML. No password was changed. The new guest email contained a 32-character Shopware order link leading to a login redirect without a session. The local proxy change preserves this route across cutover for GET and HEAD only. Verify it on the next restricted deployment. Pinned AGB, privacy, registration and recovery links returned 200 at the backend after redirects.

## Historical open items before the latest acceptance pass

- **Checkout and channel.** Before the interrupted test, isolated database inspection found one earlier guest Vorkasse order (€800 gross, €672.27 net) and four registered private orders for one account and one product. All five use one nonproduction channel matching their customers. This supports guest and private persistence only. Verify guest isolation, review and recovery across browsers and cross-channel isolation. The offline sandbox has one active channel, one customer group, no matching approved business group, and no HTTPS sales channel domain. Use isolated synthetic fixtures for the missing contexts. Do not bind staging to the production API.
- **Business and invoice.** Invoice is excluded for all VIERO customers. The local inactive method cannot prove selective eligibility. Verify direct API rejection for guest, private, pending and first-order business accounts and eligibility for approved repeat customers. Keep frontend invoice off.
- **Confirmation.** Each of the four registered orders has one matching MailCatcher message to the recorded address. Plain and HTML contain €19.99 and the correct reference, VIERO plus number for two Vorkasse orders and number alone for two direct transfers. The new guest delivery and recovery checks are documented above. Verify deployed order links, authenticated mail delivery and cross-channel isolation. The existing SPF mx mechanism covers the old IP through the unchanged MX host. The include currently authorizes 85.13.159.116. DKIM and DMARC records resolve. No signed outgoing message was inspected. The SPF a mechanism would additionally authorize the new apex address after cutover, so review that change before switching.
- **Legal and mobile.** Record owner review of current disclosures and terms plus mobile checkout through confirmation.
- **Credential rotation.** Rotate the credentials visible in the supplied screenshots privately, invalidate the pictured panel session and verify dependent services after rotation.

## Staging isolation and browser verification, 23 December 2026

The Store API key for isolated channel `0196c46cd10c706c84e27c1e8adff38b` was retrieved through Shopware Admin API and stored only in the mode-0600 staging environment file. From the staging app container, the channel context returned HTTP 200 with that channel ID and EUR. Its available methods were Vorkasse and Direktüberweisung only; invoice was absent. The HTTPS Redis REST adapter passed PING, SET-NX, EVAL and GET using an isolated probe key, which was removed after verification.

The app is reachable at `http://localhost:3100` through a Docker host-port binding to `127.0.0.1` only. Shopware, Redis and the Redis REST adapter remain on the Docker internal network. Only the browser proxy has a second, non-NAT bridge; masquerading and inter-container communication are disabled there. No Shopware or Redis port is published to the host. The private runtime uses the staging channel, `SITE_URL=https://localhost:3100`, and staging writes; launch approval remains false.

The Shopware clone's mail transport resolves to unauthenticated loopback SMTP on port 1025, with its local MailCatcher available only inside the shared Shopware network namespace. No external SMTP credentials are configured there. The catcher contained zero messages during this verification.

Browser evidence is partial. The home, checkout and guest-checkout routes returned HTTP 200, and the guest form showed the test-environment banner. At a 390-pixel viewport, the checkout document and body were 375 pixels wide, with no horizontal overflow. However, the product listing and a product-detail page remained on the loading indicator despite successful HTTP 200 responses from the isolated context, category, product, navigation and cross-selling Store API calls. The registration route also reported registration disabled. No cart item, staging order, recovery email or confirmation email was created. Therefore the four outstanding acceptance checks remain false; the mobile observation does not establish checkout through confirmation.

Further diagnosis compared the running app with the matching build's standalone server, without rebuilding. Both served the guest-checkout and product routes with HTTP 200, but the catalog still showed “Ihre Materialwelt wird vorbereitet” and the product page “Einen Moment bitte.” The guest form rendered, but there was no cart item to continue with. Browser network evidence included a 400 from Next's image optimizer for a Shopware-hosted product image; its relationship to the stalled product content is unproven. The standalone runtime therefore did not resolve the checkout blocker. No order or email was submitted or generated, and no acceptance result was changed.

The last reported online preflight's eight remaining requirements were not eight open acceptance checks: four were the outstanding checks listed above; one was missing production Redis REST configuration; one was configured production guest-payment availability; one was the derived `productionReady` gate; and one was explicit launch approval, which remains intentionally false. No production build or new online preflight was run in this continuation.

## Production backup and restore, 23 December 2026

**Independent SQL restore passed.** The owner identified production database `d044ae31` (`oberflaechenwelt_2025`) and reported the following ALL-INKL recovery points. Times and sizes are as displayed by the provider.

| Resource | Automatic recovery points | Latest on 23 December | Size |
| --- | ---: | --- | ---: |
| Database | 10 | 09:36 | 26.270 MB |
| Webspace | 10 | 05:10 | 387.822 GB |

The existing private archive `~/VIERO-Backups/2026-12-23/d044ae31.sql.gz` was verified without a new export. File mode 600, containing directory 700. Full gzip read passed. SHA-256 matched `4da1dfc12150d7355cc8fa4acae01c66c5bf2a4a98d2585e066d8e60e8ac6c19`. The dump contained 275 CREATE TABLE and 4,380 INSERT statements.

The complete SQL stream imported successfully into a fresh MariaDB 10.6.28 database matching the dump header. The dedicated container used a read-only root filesystem, tmpfs data and temporary directories, no Docker network, Unix socket only, disabled database events and disabled container logging. No Shopware, mail or integration services ran against the restored data. Neither existing database was a restore target.

- All 275 table names matched the archive. Every individual table row count matched, totaling 396,036 rows.
- CHECK TABLE returned OK for all 275 tables. None of the 454 declared foreign keys had orphaned references.
- The disposable container and temporary storage were removed. The staging Shopware and Redis containers remained running.

This verifies SQL recovery from the independent archive. Provider snapshots were inventoried by the owner. No webspace restore or live application recovery was performed. Preserve transactions created after the backup during any recovery.

## Execution after evidence and approval

1. Preserve the hosting evidence. Record only completed checks. Run the online preflight with the actual production settings and final checklist. Require zero failures. Commit reviewed evidence and merge to main. Follow [Namecheap operations](namecheap-operations.md). Dispatch `gh workflow run deploy-namecheap.yml --ref main -f target=production -f operation=build`. Require successful checks and matching SHA. Run `bash scripts/namecheap-local.sh RUN_ID-ATTEMPT --check`, then the same command without --check for restricted promotion. Verify current and previous links, preview noindex and checkout lock at the pinned origin. Keep 51278433108-1 available.
2. Present GO/NO-GO with the new release and payment scope. Require explicit Doven approval for ordering and DNS. Recheck both authoritative servers and zone export immediately before editing. Stop on drift. Verify SPF sender coverage because the apex SPF includes the a mechanism. Confirm www and shopware still inherit the wildcard. Never edit the wildcard.
3. After approval, validate the proposed environment using `npm run release:check -- --online --activation` in a trusted checkout with the same signed-off commit and runtime configuration. Only then change VIERO_RELEASE_MODE to live and VIERO_LAUNCH_APPROVED to true in viero-production. Keep staging writes and invoice false. Restart that app only. Verify pinned HTTPS apex, www redirect, public indexing policy, catalog, cart and payment restrictions before switching traffic.
4. ALL-INKL KAS, zone viero-deutschland.de. Both ns5.kasserver.com and ns6.kasserver.com returned the following A answers with TTL 7200 and no AAAA on 23 December.

| Name | Existing IPv4 | Proposed IPv4 |
| --- | --- | --- |
| @ | 85.13.153.191 | 198.54.126.125 |
| www (inherited) | 85.13.153.191 | 198.54.126.125 |
| shopware (inherited) | 85.13.153.191 | unchanged |

Update the apex A and add an explicit www A, retaining TTL 7200. Leave the wildcard A at 85.13.153.191 so shopware continues to resolve to ALL-INKL. Preserve NS, MX, TXT, mail, backend, other storefronts and old channel mappings. Check both authoritative servers and public resolvers, TLS, redirects, checkout, backend noindex and Oberflächenwelt. Monitor both origins through cache expiry and reconcile orders across the transition. No live test purchase without separate authorization.

5. On failure immediately restore preview and approval false, restart production and restore the apex A to 85.13.153.191 and remove only the added www override to restore wildcard inheritance. Verify both servers and origins. For application rollback confirm previous under lock and use `bash scripts/namecheap-local.sh rollback PREVIOUS_ID`. Never restore old order data over new transactions or clear Redis reservations.

## Final owner scope approval — 23 December 2026

Doven explicitly approved:
- Initial production payments: Vorkasse and Direktüberweisung.
- Rechnung, Lastschrift, Kreditkarte, Apple Pay and Google Pay remain disabled.
- Current Impressum, AGB, Datenschutz and Widerrufsbelehrung approved for launch.
- Existing product-specific backorder policy preserved.

Selective invoice eligibility is deferred until a separate verified release.
Invoice exclusion must remain enforced by the frontend and Shopware backend.

This approval does not authorize DNS changes or production order activation.

## Historical staging continuation before the latest acceptance pass

The prior isolated guest submission was reconciled before any further checkout attempt. The Shopware container's local MailCatcher contained exactly one message for the 18:04 test: subject `Order confirmation`, Shopware order number `10006`, the synthetic `Variant product`, quantity 1, total gross €19.99 and €0 shipping. The message body stated that the order was received. Only the local Shopware-network MailCatcher was queried; recipients, message content and the bearer order link were not copied into this repository. This confirms an order-confirmation email was generated for the isolated guest submission, but it is not a direct database read of the order's channel assignment.

The order had already been submitted from the staging app after its runtime Store API context returned the isolated primary channel `0196c46cd10c706c84e27c1e8adff38b` and EUR. The isolated Redis REST adapter had returned PONG. No production credentials, SMTP, order endpoint or DNS were used. No second order was submitted.

The browser did not render the order confirmation after submission; the staging server reported `ShopwareError: RESPONSE` from the confirmation route's `/order` call. The captured production-mode stack contains only minified client and route chunks and the generic error code; it does not include the Store API response or Zod issue paths. The confirmation route validates the response against the extended account-order schema in `lib/shopware/confirmation.ts`, so a schema mismatch is implicated but the failing field is not established. A later direct visit used a fresh browser session without the guest context and showed the generic app error boundary; it is not a reproduction of the original authenticated confirmation request. That visit emitted React error `#441`, but the captured browser session had no failed network requests, so it does not establish the order-response root cause.

The staging server also logged a Next image-optimizer HTTP 400 because `https://localhost` resolved to `127.0.0.1`; private-IP image access was not enabled, preserving the optimizer's SSRF protection. This image error is separate from the successful product/cart path and the order-response failure. A startup cache warning reported `EACCES` under `/tmp/app-next-originfix/.next/cache`; a later check as the app's UID 1000 confirmed that path is currently readable and writable. No production image-security option was changed.

The earlier actual frontend run did render the isolated synthetic product and add it to the cart at €19.99. The image optimizer's HTTP 400 remained a separate image request; the product and cart were usable independently. The registration-origin mismatch was corrected for staging, and the guest registration then succeeded.

These are partial results only. `stagingCheckoutAndChannelIsolation`, `businessApprovalAndInvoiceBackendRules`, `confirmationRecoveryAndOrderEmails` and `legalContentAndMobileCheckout` remain unpassed in `config/launch-acceptance.json`. In particular, registered-private checkout, a genuinely owner-approved business fixture, the invoice backend matrix, account-recovery verification in this continuation, confirmation-page rendering, and mobile checkout through confirmation were not established here. No approved-business status was fabricated and invoice remains unavailable. No final production build, online preflight, production ordering activation or DNS change was performed. Final status remains **NO-GO**.
