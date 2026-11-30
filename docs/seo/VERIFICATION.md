# SEO implementation verification — 2026-12-01

## Automated results

| Check                                                 | Result                              | Scope                                                                                                     |
| ----------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Pre-change regression baseline                        | 61/61 passing                       | Existing commerce, account, payment policy, catalog, consent, content and visualizer tests                |
| Final `npm test`                                      | **78/78 passing**, no skipped tests | Existing tests plus SEO unit/route/CLI tests and variant regression                                       |
| `npm run typecheck`                                   | Pass                                | Entire TypeScript repository                                                                              |
| `npm run lint`                                        | Pass, no warnings                   | Entire repository                                                                                         |
| `SITE_URL=https://viero-deutschland.de npm run build` | Pass                                | Optimized Next 16.4.6 build, all route compilation                                                        |
| `npm run seo:smoke`                                   | **17/17 built-route checks pass**   | Built Next server backed exclusively by a localhost fake Shopware API                                     |
| `git diff --check`                                    | Pass                                | No whitespace errors                                                                                      |
| Google Rich Results Test                              | Not run                             | Requires approved deployed representative URLs; local checks do not imply eligibility                     |
| Schema Markup Validator                               | Not run                             | External validation remains a release task                                                                |
| Browser/mobile visual QA                              | Not run                             | HTTP rendering checks are not viewport, hydration or interaction tests                                    |
| Live authenticated commerce/payment end-to-end        | Not run                             | Existing mocked regression coverage passes; test accounts/payment sandbox and staging approval are needed |

Local server tests were run with permission to bind localhost because the default execution sandbox blocks listening ports. They performed no production requests. Smoke evidence is written to ignored `.seo-reports/smoke.json` and may be regenerated with the documented command.

## Representative built-route checks

| Page                           | Observed outcome and assertions                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Homepage                       | HTTP 200, server-rendered H1 and WebSite schema                                      |
| Category page 2                | HTTP 200, self canonical includes `?page=2`, translated source metadata              |
| Empty category page 3          | Next streamed HTTP 200, mandatory injected noindex; not treated as indexable content |
| Filtered category              | HTTP 200, noindex                                                                    |
| Catalog search                 | HTTP 200, noindex                                                                    |
| Ignored catalog page parameter | HTTP 200, noindex, canonical `/produkte` because the catalog is not paginated        |
| Standalone product             | HTTP 200, schema price 42.95 matches visible fixture price `42,95`                   |
| Out-of-stock variant           | HTTP 200, schema OutOfStock and visible fixture variant price `58,10`                |
| Parent product selector        | HTTP 200, no invented concrete Offer                                                 |
| Legacy product alias           | Genuine HTTP 308, direct canonical product destination                               |
| Login, checkout, cart          | HTTP 200, HTTP noindex and private/no-store                                          |
| Unpublished article            | Next streamed HTTP 200, noindex and not-found content; not in sitemap                |
| Unknown URL                    | HTTP 404                                                                             |
| Sitemap                        | HTTP 200, image entries, no draft articles                                           |
| Production diagnostics         | HTTP 404                                                                             |

Fixture prices and identifiers are test data only. They are not claims about actual shop pricing or stock. The smoke harness verifies that anonymous SEO rendering does not call account/order/checkout/payment APIs. It does not purchase, authenticate or simulate a real payment.

## Structured-data validation

Tests validate script-safe JSON-LD serialization, absolute identities, one-based breadcrumbs, product name/SKU/description/images, finite exact source prices, ISO-style currency, known/unknown availability, parent/variant distinctions and absence of fabricated ratings, reviews, shipping or return terms. The crawler detects malformed JSON, missing product fields, missing Product nodes, duplicate Product nodes and malformed offers. This is targeted structural validation, **not** a complete Schema.org vocabulary validator or Google rich-result certification.

Product schema represents the canonical page's source product. Alternate interactive selections have explicit links to their own product URLs. No cross-customer price cache was introduced. The built checks caught an existing missing-option bug: `matchingVariant(variants, {})` selected the first unrelated sibling. `lib/content/product-colours.ts` now refuses empty selections, retaining the requested product and its actual price. A regression test covers that failure.

## Dashboard, workflow and crawl verification

A localhost fixture integration test executes the real audit and review CLIs from an isolated temporary directory. It verifies report generation, escaped dashboard output, bounded discovery, GET-only crawling, missing-title suggestions, no automatic approval, explicit approval export and rollback removal from the export. Pure tests cover internal graph/orphan/broken-link signals, canonical/metadata/noindex checks, meaningful alt rules, JSON-LD parsing, keyword uncertainty and conflicting ownership, GSC aggregate calculation and field CWV thresholds. Sitemap tests use mocked Store API responses and assert navigation listing/CMS category inclusion, footer/inactive/external exclusion, image entries and incomplete/repeated/oversized/unavailable enumeration failures.

## Performance comparison

| Measurement                   | Before                                               | After                                                                             | Interpretation                                        |
| ----------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Field LCP p75                 | Not available                                        | Not available                                                                     | No measured improvement claimed                       |
| Field INP p75                 | Not available                                        | Not available                                                                     | No measured improvement claimed                       |
| Field CLS p75                 | Not available                                        | Not available                                                                     | No measured improvement claimed                       |
| Organic revenue/conversion    | Not available                                        | Not available                                                                     | Authorized analytics required                         |
| Source price caching          | Request-scoped, no shared cache                      | Preserved                                                                         | Customer-context correctness retained                 |
| Sitemap product order         | Unspecified                                          | Stable ID order                                                                   | Prevent pagination drift; not a CWV claim             |
| Catalog/category completeness | Category cap of 100; silent sitemap partial response | Full bounded category enumeration and explicit incomplete sitemap failures        | Correctness improvement, not a measured latency claim |
| Performance tooling           | No SEO audit comparison/export importer              | Bounded request timing/HTML-byte comparison and authorized field aggregate import | Enables future matched baseline/after measurement     |

There was no reproducible pre-change browser/field benchmark. Test duration and build compilation time are not storefront performance evidence. Full-catalog loading, font loading, real LCP, mobile interaction and CDN performance remain data-driven investigation work. Disabling metadata streaming globally was considered during validation and not retained; native streaming behavior and its noindex fallback are documented.

## Remaining integration and release gates

- Exact Shopware backend version, active native theme, installed plugins and Administration ACLs are outside this repository.
- The local dashboard and review/export tools are implemented. A native Shopware Administration module and automatic production publication are not implemented without backend source/identity infrastructure. Local review history is not a tamper-proof multi-user audit ledger.
- Keyword volume, SERP characteristics, business value and feasibility are unverified. Only the historical Wanddekoration category has a provisional URL mapping. Unverified clusters deliberately have no invented URL or priority.
- Authorized GSC/GA4/Merchant service connections, organic revenue attribution, real rich-result validation, live crawler/CDN policy and field CWV collection remain external actions. Aggregate import code is implemented; no tracking script or credentials were added.
- Merchant XML is a local preview, not a submitted feed. Source price/availability/description/image checks are implemented; shipping, returns, full variant attributes, identifiers and policy review remain required.
- Editorial routes/components and review gates are implemented. Drafts remain unpublished until real sources, dates, responsible editors, imagery and manual technical review are supplied. No claim is made that code alone verifies expert accuracy.
- Sitemap is a single URL set with explicit limits; partition it before the URL cap. The audit crawler reports bounded coverage and currently does not traverse sitemap indexes. Source outage produces a visible sitemap error rather than a misleading successful partial catalog.
- Private routes retain authentication; noindex is not an access-control mechanism. Production CDN handling of `private, no-store` must be verified.
- Production SITE_URL configuration, mobile visual checks, authenticated staging acceptance and deployment authorization are still required. No production data was modified and no deployment was performed.

## Files changed for this implementation

Existing files extended: `.env.example`, `.gitignore`, `package.json`, `proxy.ts`, `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, the product/category/catalog page routes, `lib/seo/index.ts`, `lib/shopware/categories.ts`, `lib/shopware/products.ts`, `lib/shopware/types.ts`, `lib/shopware/resolve.ts`, `lib/content/product-colours.ts`, `tests/product-colours.test.ts`.

Added SEO modules: `lib/seo/policy.ts`, `structured-data.ts`, `sitemap.ts`, `keywords.ts`, `editorial.ts`, `audit.ts`, `workflow.ts`, `measurement.ts`, `merchant.ts`; `components/seo/json-ld.tsx`; checkout/cart metadata layouts; `app/ratgeber/[slug]/page.tsx`; `scripts/seo-audit.ts`, `seo-review.ts`, `seo-feed.ts`, `seo-compare.ts`, `seo-smoke.ts`; `tests/seo.test.ts`, `tests/seo-cli.test.ts`; and `docs/seo/` audit, architecture/runbook, verification and roadmap documents.

The repository already contained extensive uncommitted changes before this work. Those were preserved. `next.config.ts` was inspected and temporarily tested with blocking metadata, then restored to its original configuration; no global metadata-streaming change remains.
