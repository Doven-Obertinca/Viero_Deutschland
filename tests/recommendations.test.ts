import { test } from "node:test";
import assert from "node:assert/strict";
import {
  imageUrl,
  lineItemImage,
  productImage,
  productImages,
} from "../lib/shopware/media";
import {
  rankRecommendations,
  recommendationView,
  projectScore,
} from "../lib/recommendations/engine";
import { documentedRules } from "../lib/recommendations/rules";
import {
  getRecommendations,
  getCrossSelling,
} from "../lib/recommendations/shopware";
import { cartImages } from "../lib/shopware/cart-images";
import type { Product } from "../lib/shopware/types";
import type { Recommendation } from "../lib/recommendations/types";
const sourceId = "a".repeat(32);
const targetId = "b".repeat(32);
const otherId = "c".repeat(32);
function product(id: string, extra: Partial<Product> = {}): Product {
  return {
    id,
    productNumber: id,
    name: "Oberfläche",
    available: true,
    calculatedPrice: { unitPrice: 15 },
    ...extra,
  };
}
function candidate(
  id: string,
  extra: Partial<Recommendation> = {},
): Recommendation {
  return {
    product: product(id),
    kind: "discovery",
    reason: "Gestaltungsidee",
    compatibility: "unverified",
    source: "catalog",
    priority: 10,
    applications: [],
    ...extra,
  };
}

test("media resolver prefers real line-item media, then the exact purchased variant", () => {
  const variant = product(targetId, {
    cover: { media: { url: "https://media.example/variant.webp" } },
  });
  const line = {
    id: "line",
    referencedId: targetId,
    cover: { url: "https://media.example/cart.webp" },
  };
  assert.equal(
    lineItemImage(line, [variant]),
    "https://media.example/cart.webp",
  );
  assert.equal(
    lineItemImage(
      {
        ...line,
        cover: { media: { url: "https://media.example/nested.webp" } },
      },
      [variant],
    ),
    "https://media.example/nested.webp",
  );
  assert.equal(
    lineItemImage({ ...line, cover: null }, [variant]),
    "https://media.example/variant.webp",
  );
  assert.equal(
    lineItemImage({ id: "line", referencedId: sourceId }, [variant]),
    null,
  );
});

test("media validation rejects unsafe URLs, non-images and sibling substitutions", () => {
  for (const value of [
    "javascript:alert(1)",
    "http://media.example/a.jpg",
    "https://user:password@media.example/a.jpg",
    "https://media.example/manual.pdf",
    "garbage",
  ])
    assert.equal(imageUrl(value), null);
  assert.equal(
    productImage(
      product(sourceId, {
        cover: {
          media: { url: "https://media.example/movie", mimeType: "video/mp4" },
        },
        media: [{ media: { url: "https://media.example/valid.webp" } }],
      }),
    ),
    "https://media.example/valid.webp",
  );
  assert.equal(
    productImages(
      product(sourceId, {
        cover: { media: { url: "https://media.example/a.webp" } },
        media: [{ media: { url: "https://media.example/a.webp" } }],
      }),
    ).length,
    1,
  );
  assert.equal(
    lineItemImage({ id: "line", referencedId: sourceId }, [
      product(targetId, {
        parentId: sourceId,
        cover: { media: { url: "https://media.example/wrong.webp" } },
      }),
    ]),
    null,
  );
  assert.equal(productImage(product(sourceId)), null);
});

test("ranking prioritizes verified components and excludes unavailable, inactive and purchased families", () => {
  const results = rankRecommendations(
    [
      candidate(sourceId, {
        product: product(sourceId, { parentId: otherId }),
      }),
      candidate(targetId, { product: product(targetId, { available: false }) }),
      candidate("d".repeat(32), {
        product: product("d".repeat(32), { active: false }),
      }),
      candidate("e".repeat(32), {
        product: product("e".repeat(32), { isCloseout: true, stock: 0 }),
      }),
      candidate("f".repeat(32), { kind: "accessory" }),
      candidate("1".repeat(32), {
        kind: "required",
        compatibility: "verified",
        priority: 1,
      }),
      candidate("2".repeat(32), {
        kind: "enhancement",
        source: "shopware",
        priority: 800,
      }),
      candidate("3".repeat(32), {
        product: product("3".repeat(32), { calculatedPrice: undefined }),
      }),
      candidate("4".repeat(32), {
        product: product("4".repeat(32), { calculatedMaxPurchase: 0 }),
      }),
    ],
    new Set([otherId]),
  );
  assert.deepEqual(
    results.map((item) => item.product.id),
    ["1".repeat(32), "2".repeat(32)],
  );
});

test("ranking deduplicates IDs and variant families and returns safe empty results", () => {
  const list = [
    candidate(sourceId),
    candidate(sourceId),
    candidate(targetId, { product: product(targetId, { parentId: otherId }) }),
    candidate("d".repeat(32), {
      product: product("d".repeat(32), { parentId: otherId }),
    }),
  ];
  assert.equal(rankRecommendations(list, new Set()).length, 2);
  assert.deepEqual(rankRecommendations([], new Set()), []);
  assert.equal(rankRecommendations(list, new Set(), 1).length, 1);
});

test("required rules need explicit review, manufacturer evidence and application conditions", () => {
  const rule = {
    productId: targetId,
    kind: "required",
    verified: true,
    sourceUrl: "https://www.vierodecoratives.com/technical-data",
    reason: "Herstellerseitig für dieses System vorgesehen.",
    applications: ["Innenwand"],
    conditions: "Nur auf dem dokumentierten Untergrund verwenden.",
  };
  assert.equal(
    documentedRules(
      product(sourceId, { customFields: { viero_recommendations: [rule] } }),
    ).length,
    1,
  );
  for (const invalid of [
    { ...rule, verified: false },
    { ...rule, sourceUrl: "https://example.com" },
    { ...rule, conditions: undefined },
    { ...rule, applications: [] },
  ])
    assert.deepEqual(
      documentedRules(
        product(sourceId, {
          customFields: { viero_recommendations: [invalid] },
        }),
      ),
      [],
    );
});

test("project matching only boosts explicit metadata and never manufactures coverage or suitability", () => {
  assert.equal(
    projectScore(
      { applications: ["Oberfläche Metallic", "Innenbereich"] },
      { area: "Innenwand", finish: "Metallic", surface: 25 },
    ),
    2,
  );
  assert.equal(
    projectScore(
      { applications: [] },
      { area: "Innenwand", finish: "Metallic" },
    ),
    0,
  );
  const view = recommendationView(
    candidate(sourceId, {
      product: product(sourceId, { minPurchase: 3, childCount: 2 }),
    }),
    "EUR",
    "net",
  );
  assert.equal(view.quantity, 3);
  assert.equal(view.requiresSelection, true);
  assert.equal(view.price, 15);
  assert.equal(view.taxState, "net");
});

test("Shopware retrieval keeps curated suggestions optional, batches media and degrades safely", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SHOPWARE_STORE_API_URL;
  const originalKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test-only";
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  const target = product(targetId, {
    cover: { media: { url: "https://media.example/target.webp" } },
  });
  const seed = product(sourceId, {
    categories: [{ id: otherId, name: "Wanddekoration" }],
  });
  try {
    globalThis.fetch = async (url, options) => {
      const path = String(url).replace("https://shop.example/store-api", "");
      const body = JSON.parse(String(options?.body ?? "{}"));
      requests.push({ path, body });
      assert.equal(
        (options?.headers as Record<string, string>)["sw-access-key"],
        "test-only",
      );
      assert.equal(options?.cache, "no-store");
      if (path.endsWith("/cross-selling"))
        return Response.json([
          {
            crossSelling: {
              id: otherId,
              name: "Erforderliches Zubehör",
              active: true,
            },
            products: [target, target],
          },
        ]);
      if (body.ids)
        return Response.json({
          elements: (body.ids as string[]).includes(sourceId)
            ? [seed]
            : [target],
        });
      return Response.json({ elements: [] });
    };
    const groups = await getCrossSelling(sourceId);
    assert.equal(groups[0].products.length, 2);
    const results = await getRecommendations(sourceId, "");
    assert.equal(results.length, 1);
    assert.equal(results[0].kind, "enhancement");
    assert.equal(results[0].compatibility, "unverified");
    assert.equal(results[0].source, "shopware");
    assert.deepEqual(await getRecommendations(sourceId, targetId), []);
    const images = await cartImages([
      { id: "a", type: "product", referencedId: targetId },
      { id: "b", type: "product", referencedId: targetId },
    ]);
    assert.equal(images.get("a"), "https://media.example/target.webp");
    assert.equal(images.get("b"), "https://media.example/target.webp");
    assert.deepEqual(requests.at(-1)?.body.ids, [targetId]);
    globalThis.fetch = async () => {
      throw new DOMException("timeout", "TimeoutError");
    };
    assert.deepEqual(await getRecommendations(sourceId, ""), []);
    assert.deepEqual(await getRecommendations("", ""), []);
    const missing = await cartImages([
      { id: "missing", type: "product", referencedId: otherId },
    ]);
    assert.equal(missing.get("missing"), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = originalUrl;
    if (originalKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = originalKey;
  }
});
