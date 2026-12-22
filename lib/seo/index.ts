import type { Metadata } from "next";

const SITE_NAME = "Viero Deutschland";

const DEFAULT_DESCRIPTION =
  "Entdecken Sie exklusive italienische Designoberflächen von Viero. Dekorative Wandbeschichtungen, edle Spachteltechniken und hochwertige Materialien für anspruchsvolle Architektur.";

export const siteUrl = (): URL => {
  const configuredUrl =
    process.env.VIERO_RELEASE_MODE !== "live" &&
    process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.SITE_URL;

  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production")
      throw new Error("SITE_URL is required in production");
    return new URL("http://localhost:3000");
  }

  const url = new URL(configuredUrl);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "SITE_URL must be an HTTP(S) origin without credentials, paths or queries",
    );
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production SITE_URL must use HTTPS");
  }
  return url;
};

export function metadata(
  title: string,
  path: string,
  description?: string | null,
): Metadata {
  const finalDescription = plainText(description) || DEFAULT_DESCRIPTION;

  const canonicalUrl = new URL(path, siteUrl()).href;

  return {
    title,

    description: finalDescription,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      title,
      description: finalDescription,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: "de_DE",
      type: "website",
    },

    twitter: {
      card: "summary_large_image",
      title,
      description: finalDescription,
    },
  };
}

export function jsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function plainText(value?: string | null): string | undefined {
  return value
    ?.replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function productMetadata(product: import("../shopware/types").Product) {
  const name =
    product.translated?.name || product.name || product.productNumber;
  return metadata(
    product.translated?.metaTitle || `${name} – Produktinformationen`,
    `/produkt/${product.id}`,
    product.translated?.metaDescription ||
      plainText(product.translated?.description)?.slice(0, 160) ||
      `${name}: Produktinformationen und verfügbare Varianten bei Viero Deutschland entdecken.`,
  );
}
