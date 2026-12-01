import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
import { releasePolicy } from "@/lib/release";
export const dynamic = "force-dynamic";
// Keep noindex pages crawlable so bots can observe the directive.
// Preserve existing crawler policy: no new AI training/retrieval allowances.
export default function robots(): MetadataRoute.Robots {
  if (releasePolicy().preview)
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dev/", "/api/"],
    },
    sitemap: new URL("/sitemap.xml", siteUrl()).href,
  };
}
