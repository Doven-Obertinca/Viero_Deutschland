# Viero launch audit — 1 December 2026

## Decision

The local Next.js application already reads the live **Viero** sales channel. A public launch with verified ordering is still outstanding. Keep the existing Shopware installation and Viero channel; a separate database or catalog migration is not needed for this approach. Oberflaechenwelt has a separate channel and must stay outside the Viero cutover.

This was a read-only inspection of the signed-in Shopware admin, authenticated Store API, local configuration and source code. No settings, DNS, orders, payments, customers or emails were changed. No purchase was submitted.

## Verified live connection

| Check | Evidence |
| --- | --- |
| Installed Shopware | Admin reports 6.6.10.4; an update is advertised. Updating is a separate compatibility project. |
| Viero channel | `01907421f12572c39efe08062d1036d5`; active; maintenance off |
| Oberflaechenwelt channel | `c9720f90db6b404cac8237a2f3929bb3`; listed separately in the same admin |
| Additional channel | A separate Headless channel exists; it is not the channel used by the current Next.js key. |
| Local API target | `https://viero-deutschland.de/store-api` |
| Key/channel match | Authenticated `/context` returns exactly the Viero channel ID above, name Viero, EUR, default Vorkasse and DHL. |
| Viero domain | Admin lists `https://viero-deutschland.de`, German, EUR. |
| Catalog | Read-only parent-product query returns 43 records total. Samples: Allure €119; Erametal €129.32; Ghibli €21.35, anonymous context. These are sample parent prices, not a full variant/pricing audit. |
| Availability | All three samples report `available: true`, `stock: 0`. Review closeout/backorder rules, variant stock and delivery promises; do not assume zero stock means unsellable. |
| Payment availability | Anonymous available-method query returns Vorkasse, Direktüberweisung, Rechnung and Lastschrift. Card is absent. This does not prove availability for every authenticated cart. |
| Shipping availability | DHL is returned. Shipping prices and rules were not exercised with customer carts. |

## Current application

The code includes customer login/registration, per-browser HttpOnly context cookies, cart mutations, checkout review, Shopware order placement, payment redirects, confirmation and order history. Shopware remains responsible for prices, taxes, shipping calculations, orders and transaction states. Implementation and automated coverage do not establish that a real purchase has passed end to end.

`README.md` contains historical statements that cart/checkout are unimplemented; these do not describe the current code. Use the current source and this audit for launch planning.

## Launch blockers and unresolved checks

1. **Production hosting and origin:** local `SITE_URL` is `http://localhost:3000`. Deploy to an HTTPS preview using its actual origin, then production with the public Viero origin. This application needs a Next.js server/runtime for actions, cookies and checkout; a static upload is insufficient. Production build/deployment was not verified in this audit.
2. **Preserve backend reachability:** changing the public Viero domain to Next.js without planning the backend route would make the current Store API URL point at Next.js. Choose and test either an independently reachable Shopware origin or deliberate reverse-proxy routing. Preserve admin/API/media/downloads, plugin routes, provider callbacks and scheduled backend work. Review absolute media URLs and all hardcoded Viero links. Do not copy the Oberflaechenwelt channel key.
3. **Account lifecycle:** password recovery currently points at the old Shopware `/account/recover` path. Registration confirmation/recovery email destinations and local registration's storefront URL must remain valid after cutover. Verify B2B approval on the backend; the frontend purchase check accepts non-guests with business account type or the configured business group, which is not alone proof of approval enforcement.
4. **Payments:** no configured card method ID is present locally and none is advertised by the API. Lastschrift is advertised by Shopware but intentionally excluded by the current frontend method mapping. The custom Direktüberweisung was previously inspected as manual transfer, so its label must not be interpreted as a verified instant-bank provider. Select the intended launch payment scope and verify its installed integration on Shopware 6.6.10.4.
5. **Bank instructions/email:** local Vorkasse recipient/IBAN/BIC variables are absent. Confirm the approved source and verify correct instructions, order reference and amount on confirmation/email. Do not reuse another channel's bank data without verification.
6. **Invoice enforcement:** Next.js restricts Rechnung by earlier non-cancelled order history. The Viero admin's “Rechnung nach XY Bestellungen” custom field appeared empty. This neither establishes nor disproves plugin enforcement. Verify backend rules directly, including first-order and post-order method-change attempts, before relying on that policy.
7. **Duplicate orders:** `lib/shopware/order-submit.ts` retains submissions in a process-local Map for 30 minutes. This cannot guarantee protection across workers, deployments or restarts. Confirm backend atomic duplicate prevention/reconciliation and exercise concurrent submissions and ambiguous timeouts before scaling live checkout.
8. **Operational acceptance:** real customer login, approval, variant selection, cart totals, tax, shipping, order placement, bank/provider outcomes, email delivery, stock updates, admin visibility, invoices and fulfillment remain unverified in this audit. Verify current legal content and checkout acknowledgements with the business owner before release.

## Completion sequence

1. Keep the current Viero sales channel and catalog. Agree the initial payment methods and intended B2B approval/invoice rules.
2. Prepare a Shopware staging copy with isolated email/payment settings and an HTTPS Next.js preview. Configure its own channel key and actual preview origin. Do not point automated order tests at production.
3. Fix the routing/account/payment/idempotency gaps above, then run a production build on the intended host. Test the final backend hostname and proxy arrangement before DNS changes.
4. Execute the acceptance matrix below. Record order IDs and results in a restricted launch record; do not commit customer data or secrets.
5. Back up Shopware and record the existing DNS/proxy configuration. Cut over only Viero after acceptance. Keep the old frontend available for rollback and preserve backend callbacks throughout.
6. Complete one explicitly authorized low-value live order, confirm it in Viero's admin and reconcile its payment/email/stock/fulfillment outcome. Test Oberflaechenwelt still loads and its checkout remains operational. Monitor order errors and payment failures after release.

## Acceptance matrix

| Area | Required result |
| --- | --- |
| Channel separation | Viero catalog, customer context, prices, orders and payment account resolve to Viero; Oberflaechenwelt remains operational. |
| Accounts | Existing/new approved business customer can purchase; guest and unapproved customer follow the intended backend policy; logout, email confirmation and recovery work on final URLs. |
| Catalog/cart | Exact variant, size/colour, quantity bounds, unavailable/backorder cases, customer pricing, taxes, DHL charges and final total match Shopware. |
| Orders | Exactly one order for double clicks, concurrent requests and interrupted responses; correct customer, channel, addresses and line items; no cross-customer access. |
| Vorkasse | Correct bank instructions and order reference; transaction stays unpaid until reconciled; email received. |
| Invoice | Eligible repeat customer allowed; first/ineligible customer blocked by backend even using direct API requests. |
| Online payments, if enabled | Success, failure, cancellation, pending, retry, authenticated provider callbacks and refund reflected correctly in Shopware; browser return alone cannot mark paid. |
| Operations | Email, invoice generation, inventory, fulfillment, backups, logs, alerts and rollback verified. |
| Public site | HTTPS, mobile ordering, final-origin canonical URLs, redirect mapping, legal links, media and downloads work. |

## Local checks

- `npm run shopware:check`: pass against live Viero.
- `npm run typecheck`: pass.
- `npm test`: 78/78 pass outside the filesystem/network sandbox. Inside the sandbox one SEO CLI test cannot bind its loopback server (`EPERM`); this was resolved by rerunning outside the sandbox.
- `npm run lint`: pass. `git diff --check`: pass. Production build and actual purchase acceptance remain separate checks.

## Official implementation references

- [Shopware sales channels](https://developer.shopware.com/docs/concepts/commerce/catalog/sales-channels.html)
- [Shopware Storefront URL considerations](https://beta-developer.shopware.com/frontends/guides/storefront-url.html) — verify details against the installed 6.6 version.
- [Next.js deployment options](https://nextjs.org/docs/app/getting-started/deploying)
- [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
