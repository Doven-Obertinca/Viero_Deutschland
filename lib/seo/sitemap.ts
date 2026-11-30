import type { Product } from "../shopware/types";

// Fail closed rather than serving a successful, silently truncated sitemap.
export async function enumerateSitemapProducts(
  load: (page: number) => Promise<{ elements: Product[]; total?: number }>,
  limit = 49000,
) {
  const products = new Map<string, Product>();
  for (let page = 1; page <= 2100; page++) {
    const result = await load(page);
    const before = products.size;
    for (const product of result.elements) products.set(product.id, product);
    if (products.size > limit)
      throw new Error("Split product sitemap before exceeding URL limit");
    if (result.total !== undefined && products.size >= result.total)
      return [...products.values()];
    if (result.elements.length < 24) {
      if (result.total !== undefined && products.size < result.total)
        throw new Error("Sitemap catalog enumeration is incomplete");
      return [...products.values()];
    }
    if (before === products.size)
      throw new Error("Sitemap catalog pagination did not advance");
  }
  throw new Error("Sitemap catalog pagination limit exceeded");
}
