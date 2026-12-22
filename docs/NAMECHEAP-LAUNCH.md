# Viero launch checklist

- [ ] Keep both Passenger apps private during preparation. Use Node 24, production Node mode, startup file `viero.cjs` after the first versioned deploy. Leave the existing startup file in place until the new release is verified. Preserve Host, HTTPS and Origin, disable page caching on personalized pages, and keep app roots outside public document roots.
- [ ] Prepare `~/viero-next-release` for preview and `~/viero-production` for the final domain. Protect GitHub environments `viero-preview` and `viero-production` with trusted branch restrictions and production review. Configure NAMECHEAP_HOST, NAMECHEAP_PORT, NAMECHEAP_USER, NAMECHEAP_SSH_KEY and verified NAMECHEAP_KNOWN_HOSTS. Use the guarded local promotion described in [Namecheap operations](namecheap-operations.md). Keep runtime secrets in Passenger only.
- [ ] ALL-INKL only for Viero: add shopware.viero-deutschland.de with TLS to the existing Shopware public directory, no redirect. Add this HTTPS domain to the existing Viero channel using its German/EUR/snippet settings. Keep the old domain mapping for rollback. Prevent duplicate indexing on the new hostname only. Check native forms, media, old links, recovery, confirmation and payment plugin routes.
- [ ] Restricted Passenger runtime settings below. Supply the existing Viero Store API key, at least one verified guest payment method, and dedicated persistent no-eviction Redis REST URL/token using the variable names in .env.example. Do not copy production credentials to test infrastructure.

```dotenv
SITE_URL=https://viero-deutschland.de
SHOPWARE_STORE_API_URL=https://shopware.viero-deutschland.de/store-api
SHOPWARE_ENVIRONMENT=production
SHOPWARE_EXPECTED_CHANNEL_ID=01907421f12572c39efe08062d1036d5
VIERO_RELEASE_MODE=preview
VIERO_LAUNCH_APPROVED=false
VIERO_STAGING_WRITES=false
VIERO_INVOICE_VERIFIED=false
```

- [ ] Use a separate sandbox API host, key, non-production channel ID, Redis, mail sink, disabled fulfillment and sandbox provider on protected preview. Set SITE_URL to the preview origin, SHOPWARE_ENVIRONMENT and VIERO_RELEASE_MODE to staging, VIERO_STAGING_WRITES=true, VIERO_LAUNCH_APPROVED=false. Check test media hosts at build time. Provider webhooks go to the plugin's documented Shopware endpoint. Browser returns go to /kasse/bestellung. Verify success, cancellation, failure, late webhook, timeout, double submission, login/logout, unapproved and approved accounts, first vs repeat invoice, variants, stock, tax, shipping, order ID, email, invoice and dispatch. Reconcile ambiguous orders in Shopware before any retry.
- [ ] Test final host via local DNS override and valid TLS. Review legacy redirects, canonical links, mobile, session isolation and rollback. Record actual evidence in config/launch-acceptance.json and rebuild. Run npm run release:check -- --online in a trusted checkout with the final runtime environment. Restore preview to read-only before switching.

## Before any future cutover

Keep a current authoritative DNS export, verified backend backup and independent fallback. Verify redirects, mail authorization, callback routing, provider configuration, TLS for apex and www and isolation from other storefronts. Obtain separate launch approval. The restricted promotion command does not perform a cutover. Use [the operations runbook](namecheap-operations.md) for application rollback.
