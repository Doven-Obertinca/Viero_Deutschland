import { mockLiveRelease } from "./release-fixture";
import { test } from "node:test";
import assert from "node:assert/strict";
import { metadata, productMetadata, siteUrl, jsonLd } from "../lib/seo";
import { listingPolicy, publicCategory, pageNumber } from "../lib/seo/policy";
import {
  productSchema,
  breadcrumbSchema,
  categorySchema,
  organizationSchema,
} from "../lib/seo/structured-data";
import { enumerateSitemapProducts } from "../lib/seo/sitemap";
import { articleSchema, publishedArticles } from "../lib/seo/editorial";
import {
  inspectHtml,
  auditSnapshots,
  linkRecommendations,
} from "../lib/seo/audit";
import {
  makeSuggestion,
  reviewSuggestions,
  approvedExport,
  type Workflow,
} from "../lib/seo/workflow";
import {
  keywordMap,
  keywordPriority,
  validateKeywordTargets,
} from "../lib/seo/keywords";
import { searchSummary, vitalsSummary } from "../lib/seo/measurement";
import { merchantPreview, validGtin } from "../lib/seo/merchant";
import { proxy } from "../proxy";
import { NextRequest } from "next/server";
import robots from "../app/robots";
import type { Product } from "../lib/shopware/types";

const product: Product = {
  id: "a".repeat(32),
  productNumber: "SKU-VERIFIED",
  name: "Marmorin",
  translated: {
    name: "Marmorin",
    description: "<p>Dokumentierte Produktbeschreibung.</p>",
  },
  calculatedPrice: { unitPrice: 42.95 },
  available: true,
  cover: {
    media: {
      url: "https://example.com/product.jpg",
      alt: "Produktgebinde Marmorin",
    },
  },
};

test("metadata has stable canonical and source overrides, with specific source-backed fallbacks", () => {
  const result = productMetadata(product);
  assert.equal(
    result.alternates?.canonical,
    new URL(`/produkt/${product.id}`, siteUrl()).href,
  );
  assert.equal(result.description, "Dokumentierte Produktbeschreibung.");
  const overridden = productMetadata({
    ...product,
    translated: {
      metaTitle: "Manuell geprüft",
      metaDescription: "Freigegebener Text",
    },
  });
  assert.equal(overridden.title, "Manuell geprüft");
  assert.equal(overridden.description, "Freigegebener Text");
  const bare = productMetadata({ id: "b".repeat(32), productNumber: "SKU-B" });
  assert.match(String(bare.description), /SKU-B/);
  assert.equal(
    metadata("Kategorie", "/kategorie/test?page=2").alternates?.canonical,
    new URL("/kategorie/test?page=2", siteUrl()).href,
  );
});

test("listing policy handles pagination, search, facets and tracking without duplicate catalog pages", () => {
  assert.equal(
    listingPolicy("/kategorie/a", { page: "2" }).path,
    "/kategorie/a?page=2",
  );
  assert.equal(
    listingPolicy("/kategorie/a", { page: "2", utm_source: "mail" }).robots,
    undefined,
  );
  assert.equal(
    (listingPolicy("/produkte", { q: "Kalkputz" }).robots as { index: boolean })
      .index,
    false,
  );
  assert.equal(
    (
      listingPolicy("/kategorie/a", { color: "beige", sort: "price" })
        .robots as { index: boolean }
    ).index,
    false,
  );
  const ignoredPagination = listingPolicy("/produkte", { page: "2" }, false);
  assert.equal(ignoredPagination.path, "/produkte");
  assert.equal((ignoredPagination.robots as { index: boolean }).index, false);
  for (const value of ["0", "-1", "Infinity", "1e2", "1.1", "10001", "bad"])
    assert.equal(pageNumber(value), 1);
  assert.equal(pageNumber(["3", "4"]), 3);
  assert.equal(publicCategory({ active: false }), false);
  assert.equal(publicCategory({ type: "link" }), false);
  assert.equal(publicCategory({ type: "page", active: true }), true);
});

test("schema uses exact variant price and known stock, without fabricated attributes", () => {
  const schema = productSchema(product, "EUR");
  assert.equal(schema.offers?.price, 42.95);
  assert.equal(schema.offers?.availability, "https://schema.org/InStock");
  assert.equal(schema.sku, product.productNumber);
  assert.equal(schema.description, "Dokumentierte Produktbeschreibung.");
  const variant = productSchema(
    {
      ...product,
      id: "b".repeat(32),
      parentId: product.id,
      available: false,
      calculatedPrice: { unitPrice: 58.1 },
    },
    "EUR",
  );
  assert.equal(variant.offers?.price, 58.1);
  assert.equal(variant.offers?.availability, "https://schema.org/OutOfStock");
  assert.match(variant.offers!.url, /bbbbbbbb/);
  assert.equal(
    productSchema({ ...product, available: undefined }, "EUR").offers
      ?.availability,
    undefined,
  );
  assert.equal(
    productSchema({ ...product, childCount: 2 }, "EUR").offers,
    undefined,
  );
  assert.equal(
    productSchema({ ...product, calculatedPrice: { unitPrice: NaN } }, "EUR")
      .offers,
    undefined,
  );
  assert.equal(productSchema(product, "EURO").offers, undefined);
  for (const key of [
    "aggregateRating",
    "review",
    "gtin",
    "shippingDetails",
    "hasMerchantReturnPolicy",
  ])
    assert.equal(key in schema, false);
  assert.ok(!jsonLd({ name: "</script><script>bad()</script>" }).includes("<"));
  assert.doesNotThrow(() => JSON.parse(jsonLd(schema)));
});

test("organization, category and breadcrumb nodes use consistent absolute identities", () => {
  const organization = organizationSchema();
  assert.equal(
    organization["@graph"][1].publisher?.["@id"],
    organization["@graph"][0]["@id"],
  );
  const crumbs = breadcrumbSchema([
    { name: "Produkte", path: "/produkte" },
    { name: "Kategorie", path: "/kategorie/a" },
  ]);
  assert.deepEqual(
    crumbs.itemListElement.map((item) => item.position),
    [1, 2],
  );
  assert.match(crumbs.itemListElement[1].item, /^http/);
  assert.equal(
    categorySchema("Kategorie", "/kategorie/a?page=2", [product]).mainEntity
      .itemListElement[0].name,
    "Marmorin",
  );
});

test("sitemap enumeration refuses repeated, incomplete, oversized and unavailable catalogs", async () => {
  const batch = Array.from({ length: 24 }, (_, i) => ({
    ...product,
    id: String(i),
  }));
  const complete = await enumerateSitemapProducts(async (page) => ({
    elements: page === 1 ? batch : [{ ...product, id: "last" }],
    total: 25,
  }));
  assert.equal(complete.length, 25);
  await assert.rejects(
    enumerateSitemapProducts(async () => ({ elements: batch, total: 48 })),
    /did not advance/,
  );
  await assert.rejects(
    enumerateSitemapProducts(async () => ({ elements: [product], total: 100 })),
    /incomplete/,
  );
  await assert.rejects(
    enumerateSitemapProducts(async () => ({ elements: batch }), 20),
    /Split/,
  );
  await assert.rejects(
    enumerateSitemapProducts(async () => {
      throw new Error("unavailable");
    }),
    /unavailable/,
  );
});

test("private commerce routes have HTTP noindex and private no-store without changing handlers", async (t) => {
  mockLiveRelease(t);
  for (const path of [
    "/konto",
    "/konto/anmelden",
    "/kasse",
    "/kasse/bestellung",
    "/warenkorb",
  ]) {
    const response = await proxy(
      new NextRequest(`https://viero-deutschland.de${path}`, {
        headers: { host: "viero-deutschland.de" },
      }),
    );
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
  assert.equal(
    (
      await proxy(
        new NextRequest("https://viero-deutschland.de/produkte", {
          headers: { host: "viero-deutschland.de" },
        }),
      )
    ).headers.get("X-Robots-Tag"),
    null,
  );
  const rules = robots().rules as { disallow: string[] };
  assert.ok(!rules.disallow.includes("/konto/"));
  assert.ok(!rules.disallow.some((path) => path.includes("?")));
});

test("draft content never appears publicly and publication requires editorial evidence", () => {
  assert.equal(publishedArticles().length, 0);
  assert.equal(
    articleSchema.safeParse({
      slug: "draft",
      title: "Entwurf",
      description: "Eine hilfreiche Beschreibung.",
      cluster: "test",
      intent: "Information",
      status: "published",
      sections: [],
      links: [],
      sources: [],
    }).success,
    false,
  );
});

const pageHtml = (title: string, path: string, content = "") =>
  `<html><head><title>${title}</title><meta name="description" content="${title} Beschreibung"><link rel="canonical" href="https://example.com${path}"></head><body><h1>${title}</h1>${content}</body></html>`;
test("HTML auditing detects real graph, JSON-LD, alt, metadata and indexing problems", () => {
  const home = inspectHtml(
    "/",
    pageHtml(
      "Marmorin Übersicht",
      "/",
      '<a href="/produkt/a">Material</a><a href="/missing">Fehler</a><img src="a"><img src="b" alt="">',
    ),
    "https://example.com",
  );
  const detail = inspectHtml(
    "/produkt/a",
    pageHtml(
      "Marmorin Kalkputz",
      "/produkt/a",
      '<script type="application/ld+json">{bad}</script>',
    ),
    "https://example.com",
  );
  const missing = inspectHtml("/missing", "", "https://example.com", 404);
  const noindex = {
    ...inspectHtml(
      "/private",
      '<meta name="robots" content="noindex">',
      "https://example.com",
    ),
    sitemap: true,
  };
  const findings = auditSnapshots(
    [home, detail, missing, noindex],
    "https://example.com",
  );
  for (const code of [
    "broken-link",
    "image-alt",
    "json-ld",
    "http-status",
    "sitemap-noindex",
    "missing-product-schema",
  ])
    assert.ok(
      findings.some((item) => item.code === code),
      code,
    );
  assert.equal(home.missingAlt, 1);
  assert.ok(
    !findings.some(
      (item) => item.path === detail.path && item.code === "orphan",
    ),
  );
  const rendered = inspectHtml(
    "/",
    '<!--<h1>Fake</h1>--><title>A &amp; B</title><h1>Real</h1><script type="application/ld+json">{"@type":"Product","name":"x"}</script>',
    "https://example.com",
  );
  assert.equal(rendered.title, "A & B");
  assert.deepEqual(rendered.h1, ["Real"]);
  assert.equal(rendered.schemas.length, 1);
});

test("link recommendations exclude unknown/noindex/self targets, enforce manual anchors and avoid reciprocal automation", () => {
  const pages = ["/a", "/b", "/c"].map((path) =>
    inspectHtml(
      path,
      pageHtml("Marmorin Kalkputz", path),
      "https://example.com",
    ),
  );
  pages[2].noindex = true;
  const suggestions = linkRecommendations(pages, [
    { from: "/a", to: "/b", anchor: "Mehr zum Material" },
    { from: "/a", to: "/missing", anchor: "Fehler" },
  ]);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].source, "manual");
  assert.equal(suggestions[0].anchor, "Mehr zum Material");
});

test("review workflow previews deterministic suggestions and supports approvals, rollback and bounded bulk operations", () => {
  const suggestion = makeSuggestion({
    path: "/produkte",
    field: "title",
    before: "",
    after: "Produkte",
    reason: "Missing",
  });
  assert.equal(
    suggestion.id,
    makeSuggestion({
      path: "/produkte",
      field: "title",
      before: "",
      after: "Produkte",
      reason: "Missing",
    }).id,
  );
  const initial: Workflow = {
    version: 1,
    suggestions: [suggestion],
    events: [],
  };
  const approved = reviewSuggestions(
    initial,
    [suggestion.id],
    "approved",
    "Redaktion",
  );
  assert.equal(approvedExport(approved).length, 1);
  assert.equal(initial.events.length, 0);
  assert.equal(
    approvedExport(
      reviewSuggestions(approved, [suggestion.id], "rolled-back", "Redaktion"),
    ).length,
    0,
  );
  assert.throws(() =>
    reviewSuggestions(initial, [suggestion.id], "rolled-back", "Redaktion"),
  );
  assert.throws(() =>
    reviewSuggestions(
      initial,
      Array(26).fill(suggestion.id),
      "approved",
      "Redaktion",
    ),
  );
  assert.throws(() =>
    reviewSuggestions(initial, [suggestion.id], "approved", ""),
  );
});

test("keyword strategy exposes uncertainty and rejects conflicting primary URL ownership", () => {
  assert.equal(keywordMap.length, 53);
  assert.ok(
    keywordMap.every(
      (keyword) =>
        keyword.searchVolume === null &&
        keyword.keywordDifficulty === null &&
        keyword.confidence === "provisional",
    ),
  );
  assert.equal(keywordPriority(), null);
  assert.equal(
    keywordPriority({
      businessValue: 2,
      productRelevance: 3,
      searchOpportunity: 4,
      rankingFeasibility: 5,
    }),
    120,
  );
  assert.throws(() =>
    validateKeywordTargets([
      { cluster: "a", path: "/a" },
      { cluster: "b", path: "/a" },
    ]),
  );
});

test("aggregate measurement calculates non-branded metrics and p75 thresholds without claiming unknown data", () => {
  const summary = searchSummary({
    source: "google-search-console",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    rows: [
      { query: "Viero", path: "/", clicks: 100, impressions: 200, position: 1 },
      {
        query: "Kalkputz",
        path: "/produkte",
        clicks: 10,
        impressions: 100,
        position: 5,
      },
    ],
  });
  assert.equal(summary.nonBrandedClicks, 10);
  assert.equal(summary.ctr, 0.1);
  assert.equal(summary.weightedPosition, 5);
  assert.equal(
    vitalsSummary({
      source: "CrUX",
      period: "28 days",
      device: "mobile",
      lcpP75Ms: 2500,
      inpP75Ms: 200,
      clsP75: 0.1,
    }).lcpGood,
    true,
  );
  assert.equal(
    vitalsSummary({
      source: "CrUX",
      period: "28 days",
      device: "mobile",
      lcpP75Ms: 2501,
      inpP75Ms: 201,
      clsP75: 0.11,
    }).inpGood,
    false,
  );
});

test("Merchant preview preserves variant identities, requires gross verified data and never fabricates identifiers", () => {
  assert.ok(validGtin("4006381333931"));
  assert.equal(validGtin("4006381333932"), false);
  const preview = merchantPreview(
    [{ ...product, parentId: "parent", ean: "invented" }],
    "EUR",
    "gross",
  );
  assert.equal(preview.count, 1);
  assert.equal(preview.submissionReady, false);
  assert.match(preview.xml, /42.95 EUR/);
  assert.match(preview.xml, /<g:item_group_id>parent/);
  assert.ok(!preview.xml.includes("<g:gtin>"));
  assert.equal(merchantPreview([product], "EUR", "net").count, 0);
  assert.equal(
    merchantPreview([{ ...product, available: undefined }], "EUR", "gross")
      .count,
    0,
  );
});

test("real sitemap route includes images and listing CMS categories, excludes aliases and footer trees", async (t) => {
  mockLiveRelease(t);
  const { default: sitemap } = await import("../app/sitemap");
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.SHOPWARE_STORE_API_URL;
  const previousKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;

  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test-only";
  try {
    globalThis.fetch = async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith("/context"))
        return Response.json({
          salesChannel: { id: "channel", navigationCategoryId: "root" },
          currency: { isoCode: "EUR" },
        });
      if (path.endsWith("/category"))
        return Response.json({
          total: 5,
          elements: [
            { id: "root", type: "page" },
            {
              id: "listing",
              parentId: "root",
              cmsPageId: "product-listing-cms",
              active: true,
              type: "page",
            },
            { id: "footer", parentId: "footer-root", type: "page" },
            { id: "external", parentId: "root", type: "link" },
            { id: "inactive", parentId: "root", active: false, type: "page" },
          ],
        });
      if (path.endsWith("/product"))
        return Response.json({ total: 1, elements: [product] });
      throw new Error("Unexpected endpoint");
    };
    const result = await sitemap();
    assert.ok(result.some((item) => item.url.endsWith("/kategorie/listing")));
    for (const id of ["root", "footer", "external", "inactive"])
      assert.ok(!result.some((item) => item.url.endsWith(`/kategorie/${id}`)));
    assert.deepEqual(
      result.find((item) => item.url.endsWith(`/produkt/${product.id}`))
        ?.images,
      ["https://example.com/product.jpg"],
    );
    assert.ok(!result.some((item) => item.url.includes("/ratgeber/")));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = previousUrl;
    if (previousKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = previousKey;
  }
});

test("legacy product aliases redirect before streaming using anonymous source lookup", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.SHOPWARE_STORE_API_URL;
  const previousKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;

  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test-key";
  try {
    globalThis.fetch = async (input, options) => {
      assert.equal(String(input), "https://shop.example/store-api/seo-url");
      assert.equal(
        (options?.headers as Record<string, string>)["sw-context-token"],
        undefined,
      );
      assert.ok(String(options?.body).includes("frontend.detail.page"));
      return Response.json({ elements: [{ foreignKey: product.id }] });
    };
    const response = await proxy(
      new NextRequest(
        "https://example.com/produkt/legacy/material?utm_source=old",
      ),
    );
    assert.equal(response.status, 308);
    assert.equal(
      response.headers.get("location"),
      `https://example.com/produkt/${product.id}?utm_source=old`,
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = previousUrl;
    if (previousKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = previousKey;
  }
});
