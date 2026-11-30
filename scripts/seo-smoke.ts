import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { writeFile, mkdir } from "node:fs/promises";
import { inspectHtml, schemaNodes } from "../lib/seo/audit";

async function main() {
  const parentId = "a".repeat(32),
    variantId = "b".repeat(32),
    singleId = "c".repeat(32),
    categoryId = "d".repeat(32),
    rootId = "e".repeat(32);
  const base = {
    productNumber: "SKU-FIXTURE",
    name: "Marmorin Prüfprodukt",
    translated: {
      name: "Marmorin Prüfprodukt",
      description: "Dokumentierte Beschreibung aus der lokalen Testquelle.",
      metaTitle: "Geprüftes Material",
      metaDescription: "Geprüfte Metabeschreibung aus lokaler Quelle.",
    },
    cover: {
      media: {
        url: "https://viero-deutschland.de/media/fixture.jpg",
        alt: "Prüfgebinde",
      },
    },
    available: true,
    calculatedPrice: { unitPrice: 42.95 },
    options: [],
  };
  const products = [
    { ...base, id: parentId, childCount: 1 },
    {
      ...base,
      id: variantId,
      parentId,
      available: false,
      calculatedPrice: { unitPrice: 58.1 },
    },
    { ...base, id: singleId },
  ];
  const category = {
    id: categoryId,
    parentId: rootId,
    path: `|${rootId}|`,
    name: "Kalkputz Prüfgruppe",
    active: true,
    type: "page",
    translated: {
      name: "Kalkputz Prüfgruppe",
      description: "Lokale Beschreibung der Prüfgruppe.",
      metaTitle: "Geprüfte Kategorie",
      metaDescription: "Lokale Metadaten der Prüfgruppe.",
    },
  };
  const context = {
    salesChannel: { id: "channel", navigationCategoryId: rootId },
    currency: { isoCode: "EUR" },
    taxState: "gross",
  };
  const requests: { path: string; method: string }[] = [];
  const api = createServer(async (request, response) => {
    const path = request.url || "/";
    requests.push({ path, method: request.method || "" });
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const json = (value: unknown) => {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(value));
    };
    if (path === "/store-api/context") return json(context);
    if (path.startsWith("/store-api/navigation/")) return json([category]);
    if (path === "/store-api/category")
      return json({ total: 1, elements: [category] });
    if (path === `/store-api/category/${categoryId}`) return json(category);
    if (path.startsWith("/store-api/category/")) {
      response.statusCode = 404;
      return json({ errors: [] });
    }
    if (path === "/store-api/product")
      return json({ total: products.length, elements: products });
    if (path.startsWith("/store-api/product-listing/"))
      return json({ total: 25, elements: body.page > 2 ? [] : [products[2]] });
    if (path.startsWith("/store-api/product/")) {
      const product = products.find(
        (product) => product.id === path.split("/").at(-1),
      );
      if (product) return json({ product });
      response.statusCode = 404;
      return json({ errors: [] });
    }
    if (path === "/store-api/seo-url")
      return json({ elements: [{ foreignKey: singleId }] });
    // Native read-only consent and footer source requests stay on this fixture.
    response.setHeader("Content-Type", "text/html");
    response.end("<div>Lokale Testquelle</div>");
  });
  await new Promise<void>((resolve, reject) => {
    api.once("error", reject);
    api.listen(0, "localhost", resolve);
  });
  const address = api.address();
  assert.ok(address && typeof address !== "string");
  const reservation = createServer();
  await new Promise<void>((resolve) =>
    reservation.listen(0, "127.0.0.1", resolve),
  );
  const appAddress = reservation.address();
  assert.ok(appAddress && typeof appAddress !== "string");
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  const port = appAddress.port;
  const app = spawn(
    process.execPath,
    [
      resolve("node_modules/next/dist/bin/next"),
      "start",
      "-p",
      String(port),
      "-H",
      "127.0.0.1",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        SITE_URL: "https://viero-deutschland.de",
        SHOPWARE_STORE_API_URL: `http://localhost:${address.port}/store-api`,
        SHOPWARE_STORE_API_ACCESS_KEY: "fixture-only-key",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  app.stdout.on("data", (data) => {
    log += String(data);
  });
  app.stderr.on("data", (data) => {
    log += String(data);
  });
  const origin = `http://127.0.0.1:${port}`;
  const results: { path: string; status: number; checks: string[] }[] = [];
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (app.exitCode !== null)
        throw new Error(`Fixture app exited: ${log.slice(-1500)}`);
      try {
        await fetch(`${origin}/robots.txt`, {
          signal: AbortSignal.timeout(500),
        });
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    async function check(path: string, status: number | number[] = 200) {
      const response = await fetch(origin + path, {
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
        headers: { "User-Agent": "Googlebot" },
      });
      const html = await response.text();
      assert.ok(
        (Array.isArray(status) ? status : [status]).includes(response.status),
        `${path}: expected ${status}, received ${response.status}`,
      );
      const snapshot = inspectHtml(
        path,
        html,
        "https://viero-deutschland.de",
        response.status,
        response.headers,
      );
      results.push({ path, status: response.status, checks: ["HTTP status"] });
      return { response, html, snapshot };
    }
    const home = await check("/");
    assert.ok(home.snapshot.h1.length);
    assert.ok(
      home.snapshot.schemas
        .flatMap(schemaNodes)
        .some((node) => node["@type"] === "WebSite"),
    );
    const listing = await check(`/kategorie/${categoryId}?page=2`);
    assert.deepEqual(listing.snapshot.canonical, [
      `https://viero-deutschland.de/kategorie/${categoryId}?page=2`,
    ]);
    assert.match(listing.html, /Geprüfte Kategorie/);
    const missingPage = await check(
      `/kategorie/${categoryId}?page=3`,
      [200, 404],
    );
    assert.ok(missingPage.snapshot.noindex);
    const filtered = await check(`/kategorie/${categoryId}?farbe=beige`);
    assert.ok(filtered.snapshot.noindex);
    const search = await check("/produkte?q=Kalkputz");
    assert.ok(search.snapshot.noindex);
    const fullCatalog = await check("/produkte?page=2");
    assert.ok(fullCatalog.snapshot.noindex);
    assert.deepEqual(fullCatalog.snapshot.canonical, [
      "https://viero-deutschland.de/produkte",
    ]);
    const detail = await check(`/produkt/${singleId}`);
    const product = detail.snapshot.schemas
      .flatMap(schemaNodes)
      .find((node) => node["@type"] === "Product");
    assert.ok(product);
    assert.equal((product.offers as { price: number }).price, 42.95);
    assert.match(detail.html, /42,95/);
    const variant = await check(`/produkt/${variantId}`);
    const variantSchema = variant.snapshot.schemas
      .flatMap(schemaNodes)
      .find((node) => node["@type"] === "Product");
    assert.equal(
      (variantSchema?.offers as { availability: string }).availability,
      "https://schema.org/OutOfStock",
    );
    assert.match(variant.html, /58,10/);
    const parent = await check(`/produkt/${parentId}`);
    const parentSchema = parent.snapshot.schemas
      .flatMap(schemaNodes)
      .find((node) => node["@type"] === "Product");
    assert.equal(parentSchema?.offers, undefined);
    const legacy = await check("/produkt/legacy/material", 308);
    assert.equal(
      legacy.response.headers.get("location"),
      `/produkt/${singleId}`,
    );
    for (const path of ["/konto/anmelden", "/kasse", "/warenkorb"]) {
      const privatePage = await check(path);
      assert.ok(privatePage.snapshot.noindex);
      assert.match(
        privatePage.response.headers.get("cache-control") || "",
        /no-store/,
      );
    }
    const draft = await check("/ratgeber/mikrozement-badezimmer", [200, 404]);
    assert.ok(draft.snapshot.noindex);
    await check("/nicht-vorhanden", 404);
    const sitemap = await check("/sitemap.xml");
    assert.match(sitemap.html, /image:image/);
    assert.ok(!sitemap.html.includes("/ratgeber/"));
    await check("/dev/shopware", 404);
    assert.ok(
      !requests.some((request) =>
        /checkout|account|order|payment/.test(request.path),
      ),
      "Anonymous SEO checks must not touch transactional APIs",
    );
    await mkdir(".seo-reports", { recursive: true, mode: 0o700 });
    await writeFile(
      ".seo-reports/smoke.json",
      JSON.stringify(
        {
          fixture: true,
          results,
          requestCount: requests.length,
          note: "Built Next server with local fake Shopware API. No production requests, payment attempts, account changes or real orders. Browser/mobile visual QA remains manual.",
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    console.log(
      `Passed ${results.length} built-route checks using local fixture data.`,
    );
  } finally {
    app.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      if (app.exitCode !== null) resolve();
      else app.once("exit", () => resolve());
    });
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Smoke checks failed");
  process.exitCode = 1;
});
