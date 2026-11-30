# Viero SEO system — implementation and operations

Implementation date: 2026-12-01. Read [the pre-change audit](AUDIT.md) first.

## Architecture

This repository is the **Next.js 16.4.6 headless storefront**, not the Shopware PHP installation. Shopware remains the source of truth for products, variants, prices, translated metadata, categories and legal CMS content. No Shopware core files, database records, customers, orders or payment configuration were changed. No deployment was performed.

Native Next metadata, robots, sitemap, proxy and server rendering are extended by small pure modules. Prices remain request-scoped and uncached across customers. Schema builders use the same validated product/currency data as storefront rendering. Parent selectors intentionally omit concrete offers; separately addressable variants use their own SKU, price, URL and known availability. Unknown shipping, return policies, ratings, certifications, GTINs and technical properties remain absent. There is one page-level Product node, with separate business and breadcrumb nodes.

| Responsibility                                 | Implementation                                                                           | Expected benefit                                                                      | Owner action                                                                    |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Product metadata and editable overrides        | `lib/seo/index.ts`, product route                                                        | Specific fallbacks and source overrides                                               | Edit approved translated metadata in Shopware                                   |
| Canonicals and facet/search directives         | `lib/seo/policy.ts`, category/catalog routes                                             | Reduce duplicate indexable URLs; distinguish real pagination                          | Review which facets deserve dedicated landing pages                             |
| Private page directives                        | account/cart/checkout metadata and `proxy.ts`                                            | Keep transactional pages out of search and shared caches                              | Retain backend authentication and CDN no-store handling                         |
| Legacy product aliases                         | `proxy.ts`, `lib/shopware/resolve.ts`                                                    | Permanent redirects before streaming, preserving stable IDs                           | Check historical URL inventory before launch                                    |
| Product, business, category, breadcrumb schema | `lib/seo/structured-data.ts`, `components/seo/json-ld.tsx`, root/product/category routes | Clear entities and source-consistent offers                                           | Live Google/Schema.org testing, verified business details                       |
| Sitemap and images                             | `app/sitemap.ts`, `lib/seo/sitemap.ts`, category/product loaders                         | Complete enumeration or explicit error, public navigation categories, image discovery | Monitor sitemap errors; split before 50,000 URLs                                |
| Keyword map                                    | `lib/seo/keywords.ts`                                                                    | Centralize 53 candidate terms and uncertainty                                         | Validate demand, relevance and primary URL ownership                            |
| Read-only SEO health                           | `lib/seo/audit.ts`, `scripts/seo-audit.ts`                                               | Find metadata, graph, schema and indexing defects                                     | Run against approved staging/live origin                                        |
| Internal links                                 | audit module and optional manual JSON overrides                                          | Contextual recommendations with valid sampled targets                                 | Review anchor language and editorial relevance                                  |
| Editorial architecture                         | `lib/seo/editorial.ts`, `app/ratgeber/[slug]/page.tsx`                                   | Reviewed answer-first articles with provenance                                        | Supply sources, author, imagery and human approval                              |
| Suggestion preview/review/rollback             | `lib/seo/workflow.ts`, `scripts/seo-review.ts`                                           | Controlled suggestions and local audit history                                        | Human review; manual Shopware import; retain originals                          |
| Search and field performance measurement       | `lib/seo/measurement.ts`, audit/compare scripts                                          | Real aggregate metrics without a new tracker                                          | Supply authorized exports and comparable periods                                |
| Merchant Center preview                        | `lib/seo/merchant.ts`, `scripts/seo-feed.ts`                                             | Compare actual variant offers and feed readiness                                      | Review shipping, returns, identifiers, variant attributes and Merchant policies |
| Regression protection                          | `tests/seo*.test.ts`, `scripts/seo-smoke.ts`                                             | Preserve SEO and commerce behavior                                                    | Perform authenticated staging and mobile visual acceptance                      |

## Running the tools

Production builds require `SITE_URL` to be the correct public **HTTPS origin**, with no path, query or credentials. Development may use `http://localhost:3000`. This deliberate configuration check prevents publishing localhost canonicals. Configure staging with its own origin; restrict staging indexability at the hosting layer before exposure.

```sh
npm test
npm run typecheck
npm run lint
SITE_URL=https://viero-deutschland.de npm run build
npm run seo:smoke
```

`seo:smoke` starts the built app and a fake Shopware server on local ephemeral ports. It overrides Store API credentials with a test-only key. It checks real rendered HTML, statuses, canonicals, noindex, prices, variants, breadcrumbs/schemas, draft exclusion, private routes, legacy redirects and sitemap images. It does not create accounts, orders or payments, or contact the production Shopware API. Binding local ports requires a runtime that permits local servers.

With the storefront already running:

```sh
npm run seo:audit -- http://localhost:3000
SEO_AUDIT_MAX_PAGES=200 SEO_AUDIT_STRICT=1 npm run seo:audit -- https://your-approved-staging.example
```

Open `.seo-reports/dashboard.html` locally. Other outputs: `audit.json`, `keyword-map.json` and `workflow.json`. Reports are ignored by Git and created with owner-only file permissions. Do not copy them into `public/` or deploy them. Crawl concurrency is four, default limit 100 (maximum 1,000), response limit 8 MB, request timeout 15 seconds. Only public allowlisted page paths are traversed. No cookies, credentials, forms, transactional APIs or external-origin redirects are followed. Redirect chains and sitemap failures are reported. This crawler currently reads a single URL-set sitemap; sitemap-index traversal is a future extension. Bounded coverage is explicitly reported and is not proof that no site-wide orphans exist.

The local dashboard needs no server, user database, frontend secret or remote script. This is intentionally not an Internet-accessible administration interface. A Shopware Administration module requires the backend extension repository, version and ACL integration. A storefront customer session is not an administrator permission.

Manual link overrides can be supplied via `SEO_LINK_OVERRIDES=/absolute/path/links.json`:

```json
[
  {
    "from": "/verified-source",
    "to": "/verified-target",
    "anchor": "Informationen zum Material"
  }
]
```

Both endpoints must exist and be indexable in the sample. Automated recommendations are limited to three contextual targets per source, prioritize categories, and avoid reciprocal recommendation pairs. They never insert links into published content automatically.

### Suggestions and rollback

```sh
npm run seo:review -- preview
npm run seo:review -- approved ID_FROM_PREVIEW "Editorial reviewer"
npm run seo:review -- rejected ID_FROM_PREVIEW "Editorial reviewer"
npm run seo:review -- export
npm run seo:review -- rolled-back ID_FROM_PREVIEW "Editorial reviewer"
npm run seo:review -- export
```

Bulk review accepts a comma-separated list of at most 25 unique IDs. Actor and timestamp are recorded. Export writes `approved-metadata.json` containing before/after values and reasons. It does **not** publish or mutate Shopware. Before importing manually, verify the current source value still matches `before`. Never apply stale suggestions over a manual edit. Rollback removes the approval from subsequent exports; reversing an already imported Shopware edit requires restoring its saved `before` value in Shopware. No automated publication endpoint exists. A filesystem lock serializes audit/review writers; after a crash, confirm no writer is running before removing `.seo-reports/.review-lock`. Local history is review support, not a tamper-proof compliance ledger.

### Search Console and Core Web Vitals

No GSC/GA4 credentials or trackers were added. Import only authorized aggregate JSON exports:

```json
{
  "source": "google-search-console",
  "startDate": "2026-11-01",
  "endDate": "2026-11-30",
  "rows": [
    {
      "query": "kalkputz kaufen",
      "path": "/produkte",
      "clicks": 10,
      "impressions": 100,
      "position": 5
    }
  ]
}
```

```json
{
  "source": "CrUX",
  "period": "28-day aggregate",
  "device": "mobile",
  "lcpP75Ms": 2500,
  "inpP75Ms": 200,
  "clsP75": 0.1
}
```

```sh
SEO_GSC_EXPORT=/absolute/path/gsc.json SEO_VITALS_EXPORT=/absolute/path/vitals.json npm run seo:audit -- https://your-approved-origin.example
npm run seo:compare -- /absolute/path/baseline-audit.json /absolute/path/after-audit.json
```

Search summaries exclude the configurable brand term `viero` by default, calculate CTR and impression-weighted position, and retain source/date context. Missing metrics stay unknown. Field thresholds use the requested p75 values: LCP ≤2,500 ms, INP ≤200 ms, CLS ≤0.1. Compare reports for the same origin under matched device, network, cache, catalog and customer conditions. HTML response timing is **not** a Core Web Vital and cannot establish a causal improvement. GA4 revenue/conversion attribution, assisted conversions, Merchant visibility and independently observed AI citations require authorized external reporting. AI referral attribution is incomplete; no universal AI visibility score is generated.

### Merchant feed preview

```sh
npm run seo:feed
```

This explicit command reads the configured Store API and writes local `merchant-preview.xml` and `merchant-review.json`. No Merchant account is connected and nothing is submitted. Parent selectors are omitted; eligible variants retain item-group IDs. Missing verified gross price, currency, availability, description or image excludes the item. Existing GTINs must pass length/checksum checks; no identifier is invented. Preview validation is not Merchant eligibility approval. Variant attribute mapping, shipping, returns and policy/account checks are still required. Re-fetch prices immediately before any authorized submission; do not serve this local file as a long-lived price feed.

## Keyword and editorial workflow

The 53 candidate terms cover Wandfarben, Dekorputz, Marmorino, Mikrozement, Kalkputz and Fachbetriebe. All volume/difficulty/business/search opportunity fields are unknown until a valid provider supplies data. The existing Wanddekoration category has a provisional URL assignment grounded in `SHOPWARE-VERIFICATION.json` (2026-10-26); current availability and intent fit must be revalidated. Other clusters intentionally have no fabricated category URL. `validateKeywordTargets` rejects competing primary URL ownership; `keywordPriority` multiplies verified business value, product relevance, opportunity and feasibility only when supplied.

Do not create a page for every keyword variant. Review mixed informational/commercial sub-intents using real SERPs and demand data. Publish only verified categories that match actual stock and technical documentation. Four initial drafts and the remaining topic backlog are stored in the editorial module. Draft routes are unavailable and excluded from sitemaps. Published records must include source links, editorial responsibility, reviewed/published/updated dates, imagery, useful sections and internal links. Code records the human review; it cannot establish that a technical claim is accurate. Add links from existing relevant categories when publishing so articles are not orphaned. No fabricated expert credentials, health claims, reviews or product promises are included.

Answers explicitly distinguish decorative coatings from complete tested wet-area systems. FAQ schema and speculative `llms.txt` were not added. The existing general crawler policy is preserved; no dedicated AI-training permissions were introduced. Infrastructure/CDN crawler access and owner preferences need separate review.

## Validation and release limitations

See [verification results](VERIFICATION.md) and [30/60/90-day roadmap](ROADMAP.md). Local schema checks establish parseability and selected field invariants, not Google rich-result eligibility or full Schema.org validation. Use the Rich Results Test and Schema Markup Validator on representative approved URLs before launch. The Next streaming contract can return HTTP 200 with injected noindex for a missing resource discovered after the loading shell is sent. Smoke checks require noindex for those responses; legacy aliases are resolved in the proxy to preserve a real 308. No broad metadata-blocking performance change was retained.

Keep the existing source-backed Impressum, privacy, shipping/payment and withdrawal documents. Legal completeness, exact backend version, active native theme, installed plugins, production CDN/robots behavior, live review integration and Google service account state cannot be proved from this frontend repository. Those require owner/backend access. No compliance guarantee, ranking gain, traffic gain, revenue gain or measured field performance improvement is claimed.
