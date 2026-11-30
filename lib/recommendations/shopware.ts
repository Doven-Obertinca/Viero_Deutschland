import "server-only";
import { cache } from "react";
import { z } from "zod";
import { storeRequest } from "../shopware/client";
import {
  productSchema,
  productListSchema,
  type Product,
} from "../shopware/types";
import { getProductsByIds } from "../shopware/products";
import { documentedRules } from "./rules";
import { rankRecommendations } from "./engine";
import type { Recommendation } from "./types";

const associations = {
  cover: { associations: { media: {} } },
  media: { associations: { media: {} } },
  properties: { associations: { group: {} } },
  categories: {},
  options: { associations: { group: {} } },
  seoUrls: {},
};
const crossSellingSchema = z.array(
  z.object({
    crossSelling: z
      .object({
        id: z.string(),
        name: z.string().nullish(),
        active: z.boolean().optional(),
        position: z.number().optional(),
      })
      .passthrough(),
    products: z.array(productSchema),
  }),
);
export const getCrossSelling = cache((id: string) =>
  storeRequest(`/product/${id}/cross-selling`, crossSellingSchema, {
    body: { associations, limit: 8 },
  }),
);
function applications(product: Product) {
  return [...(product.properties ?? []), ...(product.options ?? [])].flatMap(
    (option) =>
      option.name ? [`${option.group?.name ?? ""} ${option.name}`] : [],
  );
}
function discovery(
  product: Product,
  source: "properties" | "catalog",
  priority: number,
): Recommendation {
  return {
    product,
    kind: "discovery",
    compatibility: "unverified",
    source,
    priority,
    applications: applications(product),
    reason:
      source === "properties"
        ? "Weitere Oberfläche aus einer verwandten Produktkategorie. Als Gestaltungsidee, nicht als Systemkomponente."
        : "Eine weitere Oberfläche aus der Kollektion entdecken. Eignung für Ihr Projekt bitte prüfen.",
  };
}

// Bounded source count and one batch per missing product set; no process-wide price cache.
export const getRecommendations = cache(
  async (sourceKey: string, excludedKey: string) => {
    const sourceIds = sourceKey
      .split(",")
      .filter((id) => /^[a-f0-9]{32}$/i.test(id));
    if (!sourceIds.length) return [];
    const excluded = new Set(excludedKey.split(","));
    const loaded = await getProductsByIds(
      [...new Set([...sourceIds, ...excluded])].sort().join(","),
    ).catch(() => []);
    const seeds = loaded.filter((product) => sourceIds.includes(product.id));
    if (!seeds.length) return [];
    loaded.forEach((product) => {
      excluded.add(product.id);
      if (product.parentId) excluded.add(product.parentId);
    });
    const candidates: Recommendation[] = [];
    const sources = [
      ...new Map(
        seeds.map((seed) => [seed.parentId || seed.id, seed]),
      ).values(),
    ].slice(0, 3);
    const groups = await Promise.all(
      sources.map(async (seed) => {
        // Shopware cross-selling inheritance varies by installed version. Ask the exact
        // variant first, then its parent only when it has no own assignments.
        let result = await getCrossSelling(seed.id).catch(() => []);
        if (!result.length && seed.parentId)
          result = await getCrossSelling(seed.parentId).catch(() => []);
        return { seed, result };
      }),
    );
    groups.forEach(({ seed, result }) =>
      result.forEach((group) => {
        if (group.crossSelling.active === false) return;
        group.products.forEach((product, index) =>
          candidates.push({
            product,
            kind: "enhancement",
            compatibility: "unverified",
            source: "shopware",
            sourceProductId: seed.id,
            reason:
              "Von der Kollektion zu Ihrer Auswahl zusammengestellt. Eine technische Systemfreigabe ist damit nicht verbunden.",
            priority: 800 - (group.crossSelling.position ?? 0) * 10 - index,
            applications: applications(product),
          }),
        );
      }),
    );
    const rules = sources.flatMap((seed) =>
      documentedRules(seed).map((rule) => ({ seed, rule })),
    );
    // Family metadata can be inherited only as relationship metadata, never as variant images.
    const parents = await getProductsByIds(
      sources
        .flatMap((seed) => (seed.parentId ? [seed.parentId] : []))
        .sort()
        .join(","),
    ).catch(() => []);
    parents.forEach((parent) =>
      documentedRules(parent).forEach((rule) => {
        const seed = sources.find((source) => source.parentId === parent.id);
        if (
          seed &&
          !rules.some(
            (entry) =>
              entry.seed.id === seed.id &&
              entry.rule.productId === rule.productId,
          )
        )
          rules.push({ seed, rule });
      }),
    );
    const targets = await getProductsByIds(
      [...new Set(rules.map((entry) => entry.rule.productId))].sort().join(","),
    ).catch(() => []);
    rules.forEach(({ seed, rule }) => {
      const product = targets.find((target) => target.id === rule.productId);
      if (product)
        candidates.push({
          product,
          kind: rule.kind,
          compatibility: "verified",
          source: "documented-rule",
          sourceProductId: seed.id,
          evidence: rule.sourceUrl,
          priority: 1000,
          reason: rule.conditions
            ? `${rule.reason} Voraussetzung: ${rule.conditions}`
            : rule.reason,
          applications: rule.applications,
        });
    });
    // Discovery is deliberately separate from compatibility; no inferred primer/tool claims.
    if (rankRecommendations(candidates, excluded, 4).length < 4) {
      const categoryIds = [
        ...new Set(
          seeds.flatMap(
            (seed) => seed.categories?.map((category) => category.id) ?? [],
          ),
        ),
      ];
      const propertyIds = [
        ...new Set(
          seeds.flatMap(
            (seed) => seed.properties?.map((property) => property.id) ?? [],
          ),
        ),
      ];
      const relatedFilters = [
        ...(categoryIds.length
          ? [{ type: "equalsAny", field: "categories.id", value: categoryIds }]
          : []),
        ...(propertyIds.length
          ? [{ type: "equalsAny", field: "properties.id", value: propertyIds }]
          : []),
      ];
      const fetchDiscovery = async (related: boolean) =>
        storeRequest("/product", productListSchema, {
          body: {
            limit: 16,
            associations,
            sort: [{ field: "id", order: "ASC" }],
            filter: [
              { type: "equals", field: "active", value: true },
              { type: "equals", field: "available", value: true },
              ...(related
                ? [{ type: "multi", operator: "OR", queries: relatedFilters }]
                : []),
            ],
          },
        });
      if (relatedFilters.length) {
        const related = await fetchDiscovery(true).catch(() => null);
        related?.elements.forEach((product) =>
          candidates.push(discovery(product, "properties", 200)),
        );
      }
      if (rankRecommendations(candidates, excluded, 4).length < 2) {
        const general = await fetchDiscovery(false).catch(() => null);
        general?.elements.forEach((product) =>
          candidates.push(discovery(product, "catalog", 50)),
        );
      }
    }
    const parentIds = [
      ...new Set(
        candidates
          .filter(
            (candidate) =>
              candidate.product.childCount && candidate.kind === "discovery",
          )
          .map((candidate) => candidate.product.id),
      ),
    ];
    if (parentIds.length) {
      const variants = await storeRequest("/product", productListSchema, {
        body: {
          limit: 80,
          associations,
          filter: [
            { type: "equalsAny", field: "parentId", value: parentIds },
            { type: "equals", field: "available", value: true },
          ],
          sort: [{ field: "id", order: "ASC" }],
        },
      }).catch(() => null);
      for (const candidate of candidates) {
        if (candidate.kind !== "discovery" || !candidate.product.childCount)
          continue;
        const variant = variants?.elements.find(
          (product) =>
            product.parentId === candidate.product.id &&
            product.available === true &&
            !product.childCount &&
            product.calculatedPrice,
        );
        if (variant) candidate.product = variant;
      }
    }
    return rankRecommendations(candidates, excluded, 8);
  },
);
