import { getContext } from "@/lib/shopware/context";
import { publicCategory } from "@/lib/seo/policy";
import { enumerateSitemapProducts } from "@/lib/seo/sitemap";
import { productImages } from "@/lib/shopware/media";
import { publishedArticles } from "@/lib/seo/editorial";
import {
  contactCategoryId,
  contactFooterCategoryId,
  contactPath,
  inspirationCategoryId,
} from "@/lib/content/contact-route";
import { academyCategoryId, academyPath } from "@/lib/content/academy-route";
import {
  aboutCategoryId,
  aboutFooterCategoryId,
  aboutPath,
} from "@/lib/content/about-route";
import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/shopware/products";
import { getCategories } from "@/lib/shopware/categories";
import { productPath } from "@/lib/shopware/urls";
import { siteUrl } from "@/lib/seo";
import { visualizerPath } from "@/lib/visualizer/model";
import { releasePolicy } from "@/lib/release";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (releasePolicy().preview) return [];
  const paths = [
    "/",
    "/produkte",
    "/toenung",
    visualizerPath,
    aboutPath,
    academyPath,
    contactPath,
    ...publishedArticles().map((article) => `/ratgeber/${article.slug}`),
  ];
  const images = new Map<string, string[]>();
  {
    const [categories, context] = await Promise.all([
      getCategories(),
      getContext(),
    ]);
    const root = context.salesChannel.navigationCategoryId;
    paths.push(
      ...categories.elements
        .filter(
          (c) =>
            publicCategory(c) &&
            c.id !== root &&
            (c.parentId === root || c.path?.split("|").includes(root)) &&
            c.id !== aboutCategoryId &&
            c.id !== aboutFooterCategoryId &&
            c.id !== academyCategoryId &&
            c.id !== contactCategoryId &&
            c.id !== contactFooterCategoryId &&
            c.id !== inspirationCategoryId,
        )
        .map((c) => `/kategorie/${c.id}`),
    );
    const products = await enumerateSitemapProducts(getProducts);
    for (const product of products) {
      const path = productPath(product);
      paths.push(path);
      images.set(
        path,
        productImages(product).map((image) => image.url),
      );
    }
  }
  if (paths.length > 50000)
    throw new Error("Sitemap must be split before exceeding 50,000 URLs");
  return [...new Set(paths)].map((path) => ({
    url: new URL(path, siteUrl()).href,
    ...(images.get(path)?.length ? { images: images.get(path) } : {}),
  }));
}
