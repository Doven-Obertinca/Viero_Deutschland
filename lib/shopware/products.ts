import { cache } from "react";
import { z } from "zod";
import { storeRequest } from "./client";
import { productListSchema, productSchema } from "./types";
export const productAssociations = {
  cover: { associations: { media: {} } },
  media: { associations: { media: {} } },
  manufacturer: {},
  properties: { associations: { group: {} } },
  deliveryTime: {},
  unit: {},
  categories: {},
  options: { associations: { group: {}, media: {} } },
  seoUrls: {},
  tax: {},
};
export const getProducts = cache((page = 1) =>
  storeRequest("/product", productListSchema, {
    body: {
      limit: 24,
      page,
      sort: [{ field: "id", order: "ASC" }],
      "total-count-mode": 1,
      associations: productAssociations,
    },
  }),
);
export const getProductInContext = cache(
  async (id: string, contextToken?: string) =>
    (
      await storeRequest(
        `/product/${id}`,
        z.object({ product: productSchema }),
        { contextToken, body: { associations: productAssociations } },
      )
    ).product,
);
export const getProduct = cache((id: string) => getProductInContext(id));
// Read every page for both catalogue filters and variant swatches.
export const getVariants = cache(async (parentId: string) => {
  const elements = await loadProducts(parentId);
  return { elements, total: elements.length };
});
export const getCatalogProducts = cache(() => loadProducts());
async function loadProducts(parentId?: string) {
  const products = new Map<string, z.infer<typeof productSchema>>();
  for (let page = 1; ; page++) {
    const result = await storeRequest("/product", productListSchema, {
      body: {
        ...(parentId
          ? { filter: [{ type: "equals", field: "parentId", value: parentId }] }
          : {}),
        limit: 100,
        page,
        "total-count-mode": 1,
        sort: [{ field: "id", order: "ASC" }],
        associations: productAssociations,
      },
    });
    const previous = products.size;
    result.elements.forEach((product) => products.set(product.id, product));
    if (
      !result.elements.length ||
      (result.total !== undefined && products.size >= result.total) ||
      result.elements.length < 100
    )
      break;
    if (previous === products.size)
      throw new Error("Catalogue pagination did not advance");
  }
  return [...products.values()];
}

// Request-scoped memoization only: prices must stay in the current customer context.
export const getProductsByIds = cache(async (idsKey: string) => {
  const ids = [...new Set(idsKey.split(","))].filter((id) =>
    /^[a-f0-9]{32}$/i.test(id),
  );
  if (!ids.length) return [];
  const result = await storeRequest("/product", productListSchema, {
    body: { ids, limit: ids.length, associations: productAssociations },
  });
  return result.elements;
});
