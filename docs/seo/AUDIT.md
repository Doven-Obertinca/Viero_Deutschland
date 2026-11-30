# SEO repository audit — 2026-11-30, before implementation

## Scope and platform

All application, component, library, test, configuration and script paths inventoried; commerce, routing, content, consent, SEO and image code inspected. This is a headless Next.js **16.4.6**, React **19.3.1** storefront, backed by Shopware Store API. No composer.json, Shopware PHP core, backend theme or plugin source exists here. Exact Shopware backend version, active native theme, installed extensions, CDN rules and Administration permissions cannot be established from this repository. Store API access is not Administration authorization. Existing working commerce and uncommitted work must be retained.

## Existing capabilities

- `lib/seo/index.ts`: German metadata, canonical, Open Graph, Twitter, plain text, script-safe JSON serialization.
- Product pages: source metadata overrides, current-context Product/Offer and BreadcrumbList, server rendering, variant selection; no fake reviews. Product paths intentionally use stable Shopware IDs. Legacy slug resolver permanently redirects to those paths. No migration justified.
- Category pages: metadata, visible name and description, server product listings, crawlable pagination. Canonical incorrectly collapses page 2+ into page 1.
- Catalog: server-derived products, client filtering, query search. Query pages inherit indexability; need noindex policy.
- Sitemap: dynamic products and categories, deduplication. Categories limited to 100; sitemap loop can hit 48,000 products; exceptions silently return an incomplete successful sitemap; CMS/link categories may be included as duplicate listing pages.
- Robots: general crawling allowed, diagnostics/API/account disallowed. Cart and checkout inherit indexable root metadata. Disallow prevents crawlers reading account noindex.
- Images: Next Image responsive sizes, gallery priority, bounded containers, HTTPS media sanitation, alt fallback to product name. Source-specific descriptive alt remains editorial work. No image sitemap.
- Legal/contact: source-backed footer CMS documents, privacy and contact routes, cookie preference handling. No legal claims should be generated.
- Account/cart/checkout/payment functionality and 61 passing tests already exist. No production writes were performed for this audit.
- No connected GSC, GA4 reporting, Merchant Center, keyword provider or authorized analytics credentials found. Consent labels alone do not establish analytics integration. No revenue, search demand, rankings or field performance data available.
- No hreflang translations; correctly avoid fabricated locales. No editorial article workflow, SEO health dashboard, link audit or suggestion history.

## Critical findings and priority

1. P1: isolate private transactional routes with noindex/no-store while retaining authentication.
2. P1: give paginated listings self canonicals, normalize page values, reject empty deep pages, noindex search/facet URLs without robots blocking.
3. P1: make sitemap enumeration bounded, complete or fail visibly; exclude non-listing categories and redirect aliases; include approved editorial pages and product images.
4. P1: consolidate schema builders and test price/availability/variant consistency; add stable business/website entities without fictional identity fields.
5. P2: unique source-derived metadata fallbacks and translated category overrides; keep Shopware as editorial source of truth.
6. P2: read-only local audit, keyword mapping, link analysis, reviewable suggestions and local dashboard. No public admin surface without a backend identity/permission system.
7. P2: add reviewed-only editorial architecture; draft content must stay outside sitemap and public routes.

## Performance baseline

Baseline `npm test`: 61/61 pass. Typecheck invoked. No CrUX/GSC field data or reproducible browser benchmark supplied. Current architecture loads complete catalog for search/listing/home, fetches source data without shared price caching, and loads four font families. Those are performance investigation targets, not measured regressions. Keep price context isolation and checkout reliability. No numerical performance improvement claimed.

## Implementation plan

Use native Next metadata/robots/sitemap, existing Store API and stable URLs; small pure SEO modules rather than a Shopware replacement. Implement foundations, reusable schemas, gated content, deterministic keyword/link/review tools, local-only reporting, then regression tests and build. No new third-party trackers or external AI calls. No production content publication or deployment.

## Evidence

Read installed Next docs for generateMetadata, sitemap and robots. Current Google documentation checked: https://developers.google.com/search/docs/appearance/structured-data/product/ ; https://developers.google.com/search/docs/appearance/structured-data/merchant-listing ; https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls ; https://developers.google.com/search/docs/crawling-indexing/block-indexing ; https://developers.google.com/search/docs/appearance/ai-features . Google rich-result and live URL validation remain external/manual checks.
