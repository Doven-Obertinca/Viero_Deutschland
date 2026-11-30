import { cache } from "react";
import { z } from "zod";
import { storeRequest } from "./client";
import { categorySchema, productListSchema } from "./types";
import { productAssociations } from "./products";
// Full category enumeration is also used by navigation and source-backed footer documents.
export const getCategories = cache(async () => {
  const elements = new Map<string, z.infer<typeof categorySchema>>();
  for (let page = 1; page <= 500; page++) {
    const result = await storeRequest(
      "/category",
      z.object({
        elements: z.array(categorySchema),
        total: z.number().optional(),
      }),
      {
        body: {
          limit: 100,
          page,
          "total-count-mode": 1,
          sort: [{ field: "id", order: "ASC" }],
          associations: { seoUrls: {}, media: {} },
        },
      },
    );
    const before = elements.size;
    result.elements.forEach((category) => elements.set(category.id, category));
    if (result.total !== undefined && elements.size >= result.total)
      return { elements: [...elements.values()], total: elements.size };
    if (result.elements.length < 100) {
      if (result.total !== undefined && elements.size < result.total)
        throw new Error("Category enumeration is incomplete");
      return { elements: [...elements.values()], total: elements.size };
    }
    if (elements.size === before)
      throw new Error("Category pagination did not advance");
  }
  throw new Error("Category pagination limit exceeded");
});
export const getCategory = cache((id: string) =>
  storeRequest(`/category/${id}`, categorySchema),
);
export const getCategoryProducts = cache((id: string, page = 1) =>
  storeRequest(`/product-listing/${id}`, productListSchema, {
    body: {
      limit: 24,
      page,
      "total-count-mode": 1,
      associations: productAssociations,
    },
  }),
);
