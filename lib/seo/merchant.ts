import type { Product } from "../shopware/types";
import { productImages } from "../shopware/media";
import { productName, productPath } from "../shopware/urls";
import { plainText, siteUrl } from "./index";
const xml = (value: unknown) =>
  String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(
      /[<>&"']/g,
      (char) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&apos;",
        })[char]!,
    );
export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(value)) return false;
  const digits = [...value].map(Number);
  const check = digits.pop();
  return (
    (10 -
      (digits
        .reverse()
        .reduce((sum, digit, index) => sum + digit * (index % 2 ? 1 : 3), 0) %
        10)) %
      10 ===
    check
  );
}
export function merchantPreview(
  products: Product[],
  currency: string,
  taxState?: string,
) {
  const rejected: { id: string; reason: string }[] = [];
  const items: string[] = [];
  for (const product of products) {
    const price = product.calculatedPrice?.unitPrice;
    const description = plainText(product.translated?.description);
    const image = productImages(product)[0];
    if (product.childCount) continue;
    if (
      taxState !== "gross" ||
      !/^[A-Z]{3}$/.test(currency) ||
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price < 0 ||
      typeof product.available !== "boolean" ||
      !description ||
      !image
    ) {
      rejected.push({
        id: product.id,
        reason:
          "Verified gross price, currency, availability, description or image missing",
      });
      continue;
    }
    const element = (name: string, value: unknown) =>
      `<g:${name}>${xml(value)}</g:${name}>`;
    const ean =
      typeof product.ean === "string" && validGtin(product.ean)
        ? product.ean
        : undefined;
    items.push(
      `<item>${element("id", product.id)}${element("title", productName(product))}${element("description", description)}${element("link", new URL(productPath(product), siteUrl()).href)}${element("image_link", image.url)}${element("price", `${price.toFixed(2)} ${currency}`)}${element("availability", product.available ? "in_stock" : "out_of_stock")}${product.parentId ? element("item_group_id", product.parentId) : ""}${product.manufacturer?.name ? element("brand", product.manufacturer.name) : ""}${ean ? element("gtin", ean) : ""}${typeof product.manufacturerNumber === "string" && product.manufacturerNumber ? element("mpn", product.manufacturerNumber) : ""}</item>`,
    );
  }
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Viero Deutschland — Feed-Vorschau</title><link>${xml(siteUrl().href)}</link><description>Lokale Produktvorschau zur Prüfung</description>${items.join("")}</channel></rss>`,
    rejected,
    count: items.length,
    submissionReady: false,
    manualChecks: [
      "Merchant account authorization",
      "Shipping settings",
      "Returns settings",
      "Identifier requirements",
      "Variant attributes",
      "Country and policy eligibility",
      "Landing-page consistency at submission time",
    ],
  };
}
