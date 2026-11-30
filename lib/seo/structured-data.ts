import type { Product } from "../shopware/types";
import { productName, productPath } from "../shopware/urls";
import { productImages } from "../shopware/media";
import { plainText, siteUrl } from "./index";

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: new URL(item.path, siteUrl()).href,
    })),
  };
}
export function organizationSchema() {
  const url = siteUrl().href;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}#organization`,
        name: "Viero Deutschland",
        url,
      },
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        name: "Viero Deutschland",
        url,
        inLanguage: "de-DE",
        publisher: { "@id": `${url}#organization` },
      },
    ],
  };
}
export function productSchema(product: Product, currency: string) {
  const url = new URL(productPath(product), siteUrl()).href;
  const description = plainText(product.translated?.description);
  const price = product.calculatedPrice?.unitPrice;
  // A parent selector is not a concrete purchasable variant. Don't invent an offer.
  const offer =
    !product.childCount &&
    typeof price === "number" &&
    Number.isFinite(price) &&
    price >= 0 &&
    /^[A-Z]{3}$/.test(currency);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    url,
    name: productName(product),
    sku: product.productNumber,
    ...(description ? { description } : {}),
    image: productImages(product).map((image) => image.url),
    ...(product.manufacturer?.name
      ? { brand: { "@type": "Brand", name: product.manufacturer.name } }
      : {}),
    ...(offer
      ? {
          offers: {
            "@type": "Offer",
            url,
            price,
            priceCurrency: currency,
            ...(typeof product.available === "boolean"
              ? {
                  availability: `https://schema.org/${product.available ? "InStock" : "OutOfStock"}`,
                }
              : {}),
          },
        }
      : {}),
  };
}
export function categorySchema(
  name: string,
  path: string,
  products: Product[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    url: new URL(path, siteUrl()).href,
    inLanguage: "de-DE",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: productName(product),
        url: new URL(productPath(product), siteUrl()).href,
      })),
    },
  };
}
