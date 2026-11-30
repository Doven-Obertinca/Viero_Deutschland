import { plainText } from "./index";
import { createHash } from "node:crypto";
export type Finding = {
  code: string;
  severity: "error" | "warning";
  path: string;
  detail: string;
};
export type Snapshot = {
  path: string;
  status: number;
  title: string;
  description: string;
  h1: string[];
  canonical: string[];
  noindex: boolean;
  links: string[];
  missingAlt: number;
  schemas: unknown[];
  invalidJsonLd: boolean;
  redirects: string[];
  elapsedMs: number;
  bytes: number;
  sitemap: boolean;
  contentHash?: string;
  contentWords?: number;
};
export function decode(value: string) {
  return value.replace(
    /&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[a-f\d]+);/gi,
    (entity) => {
      const named: Record<string, string> = {
        "&amp;": "&",
        "&quot;": '"',
        "&apos;": "'",
        "&lt;": "<",
        "&gt;": ">",
        "&nbsp;": " ",
      };
      if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
      const number = entity.startsWith("&#x")
        ? parseInt(entity.slice(3, -1), 16)
        : Number(entity.slice(2, -1));
      return number > 0 && number <= 0x10ffff
        ? String.fromCodePoint(number)
        : entity;
    },
  );
}
function attributes(tag: string) {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(
    /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
  ))
    attrs[match[1].toLowerCase()] = decode(
      match[2] ?? match[3] ?? match[4] ?? "",
    );
  return attrs;
}
export function schemaNodes(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(schemaNodes);
  if (!value || typeof value !== "object") return [];
  const node = value as Record<string, unknown>;
  return [node, ...Object.values(node).flatMap(schemaNodes)];
}
export function inspectHtml(
  path: string,
  html: string,
  origin: string,
  status = 200,
  headers?: Headers,
): Snapshot {
  const url = new URL(path, origin);
  const clean = html.replace(/<!--[\s\S]*?-->/g, "");
  const visible = clean.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const tags = [
    ...visible.matchAll(/<(meta|link|a|img)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi),
  ].map((match) => ({
    tag: match[1].toLowerCase(),
    attrs: attributes(match[0]),
  }));
  const meta = tags.filter((tag) => tag.tag === "meta");
  const canonicals = tags.filter(
    (tag) =>
      tag.tag === "link" && tag.attrs.rel?.split(/\s+/).includes("canonical"),
  );
  const links = tags
    .filter((tag) => tag.tag === "a")
    .flatMap((tag) => {
      try {
        const link = new URL(tag.attrs.href, url);
        if (link.origin !== url.origin || link.username || link.password)
          return [];
        return [link.pathname + link.search];
      } catch {
        return [];
      }
    });
  let invalidJsonLd = false;
  const schemas = [
    ...clean.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi),
  ].flatMap((match) => {
    if (attributes(match[1]).type !== "application/ld+json") return [];
    try {
      return [JSON.parse(match[2]) as unknown];
    } catch {
      invalidJsonLd = true;
      return [];
    }
  });
  const main = visible.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || "";
  const content = decode(
    plainText(
      main.replace(/<(nav|header|footer|form)\b[^>]*>[\s\S]*?<\/\1>/gi, ""),
    ) || "",
  );
  const contentWords = content.split(/\s+/).filter(Boolean).length;
  return {
    ...(contentWords >= 50
      ? { contentHash: createHash("sha256").update(content).digest("hex") }
      : {}),
    contentWords,
    path,
    status,
    title: decode(
      plainText(visible.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || "",
    ),
    description:
      meta.find((tag) => tag.attrs.name?.toLowerCase() === "description")?.attrs
        .content || "",
    h1: [...visible.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((match) =>
      decode(plainText(match[1]) || ""),
    ),
    canonical: canonicals.map((tag) => {
      try {
        return new URL(tag.attrs.href, url).href;
      } catch {
        return tag.attrs.href || "";
      }
    }),
    noindex:
      /noindex/i.test(headers?.get("x-robots-tag") || "") ||
      meta.some(
        (tag) =>
          /^(robots|googlebot)$/i.test(tag.attrs.name || "") &&
          /noindex/i.test(tag.attrs.content || ""),
      ),
    links: [...new Set(links)],
    missingAlt: tags.filter((tag) => tag.tag === "img" && !("alt" in tag.attrs))
      .length,
    schemas,
    invalidJsonLd,
    redirects: [],
    elapsedMs: 0,
    bytes: Buffer.byteLength(html),
    sitemap: false,
  };
}
export function auditSnapshots(pages: Snapshot[], origin: string): Finding[] {
  const findings: Finding[] = [];
  const add = (
    page: Snapshot,
    code: string,
    detail: string,
    severity: Finding["severity"] = "warning",
  ) => findings.push({ path: page.path, code, detail, severity });
  const byPath = new Map(pages.map((page) => [page.path, page]));
  for (const page of pages) {
    if (page.status === 0) {
      add(page, "fetch-failed", "Request failed; HTTP status unknown", "error");
      continue;
    }
    if (page.status >= 400) {
      add(page, "http-status", `HTTP ${page.status}`, "error");
      continue;
    }
    if (page.redirects.length > 1)
      add(page, "redirect-chain", page.redirects.join(" → "));
    if (page.noindex) {
      if (page.sitemap)
        add(
          page,
          "sitemap-noindex",
          "Noindex URL included in sitemap",
          "error",
        );
      continue;
    }
    if (!page.title) add(page, "missing-title", "Missing page title", "error");
    if (!page.description)
      add(page, "missing-description", "Missing meta description");
    if (page.h1.length !== 1 || !page.h1[0])
      add(page, "h1", `Expected one descriptive H1; found ${page.h1.length}`);
    if (
      page.canonical.length !== 1 ||
      page.canonical[0] !== new URL(page.path, origin).href
    )
      add(
        page,
        "canonical",
        "Missing, multiple or non-self canonical; review normalization",
        "error",
      );
    if (page.missingAlt)
      add(
        page,
        "image-alt",
        `${page.missingAlt} image(s) missing alt attribute; empty decorative alt is allowed`,
      );
    if (page.invalidJsonLd)
      add(page, "json-ld", "JSON-LD cannot be parsed", "error");
    const nodes = page.schemas.flatMap(schemaNodes);
    const products = nodes.filter((node) => node["@type"] === "Product");
    if (products.length > 1)
      add(
        page,
        "duplicate-product-schema",
        "Multiple Product nodes; review variant grouping and duplicate plugins",
      );
    if (page.path.startsWith("/produkt/") && !products.length)
      add(
        page,
        "missing-product-schema",
        "Product page has no Product node",
        "error",
      );
    for (const node of products) {
      if (
        !node.name ||
        !node.sku ||
        !Array.isArray(node.image) ||
        !node.image.length
      )
        add(page, "product-data", "Product name, SKU or image incomplete");
      const offers = Array.isArray(node.offers)
        ? node.offers
        : node.offers
          ? [node.offers]
          : [];
      for (const offer of offers as Record<string, unknown>[]) {
        if (
          typeof offer.price !== "number" ||
          !Number.isFinite(offer.price) ||
          offer.price < 0 ||
          !/^[A-Z]{3}$/.test(String(offer.priceCurrency))
        )
          add(page, "offer", "Offer price/currency invalid", "error");
      }
    }
    for (const link of page.links) {
      if ((byPath.get(link)?.status ?? 0) >= 400)
        add(page, "broken-link", `Broken internal target: ${link}`, "error");
    }
    if (
      page.path !== "/" &&
      !pages.some(
        (other) => other.path !== page.path && other.links.includes(page.path),
      )
    )
      add(
        page,
        "orphan",
        "No inbound link in this bounded crawl; verify against complete site graph",
      );
  }
  const hashes = new Map<string, Snapshot[]>();
  for (const page of pages.filter(
    (page) =>
      page.status === 200 &&
      !page.noindex &&
      !page.redirects.length &&
      page.contentHash,
  )) {
    const hash = page.contentHash!;
    hashes.set(hash, [...(hashes.get(hash) || []), page]);
  }
  for (const group of hashes.values())
    if (group.length > 1)
      group.forEach((page) =>
        add(
          page,
          "duplicate-content",
          "Identical main text in sample; check variant and canonical intent before changing content",
        ),
      );
  for (const field of ["title", "description"] as const) {
    const groups = new Map<string, Snapshot[]>();
    for (const page of pages.filter(
      (page) =>
        !page.noindex &&
        page.status === 200 &&
        !page.redirects.length &&
        page[field],
    ))
      groups.set(page[field], [...(groups.get(page[field]) || []), page]);
    for (const group of groups.values())
      if (group.length > 1)
        group.forEach((page) =>
          add(
            page,
            `duplicate-${field}`,
            `Shared with ${group
              .filter((other) => other !== page)
              .map((other) => other.path)
              .join(", ")}`,
          ),
        );
  }
  return findings;
}
export function linkRecommendations(
  pages: Snapshot[],
  overrides: { from: string; to: string; anchor: string }[] = [],
) {
  const exists = new Map(
    pages
      .filter(
        (page) =>
          page.status === 200 && !page.noindex && !page.redirects.length,
      )
      .map((page) => [page.path, page]),
  );
  const suggestions = new Map<
    string,
    { from: string; to: string; anchor: string; source: "manual" | "context" }
  >();
  for (const link of overrides) {
    if (
      link.from !== link.to &&
      exists.has(link.from) &&
      exists.has(link.to) &&
      link.anchor.trim()
    )
      suggestions.set(`${link.from}:${link.to}`, { ...link, source: "manual" });
  }
  const tokens = (page: Snapshot) =>
    new Set(
      `${page.title} ${page.h1.join(" ")}`
        .toLocaleLowerCase("de")
        .match(/[\p{L}]{5,}/gu) || [],
    );
  for (const from of exists.values()) {
    const sourceWords = tokens(from);
    const targets = [...exists.values()]
      .filter(
        (to) =>
          to.path !== from.path &&
          !from.links.includes(to.path) &&
          !to.links.includes(from.path) &&
          [...tokens(to)].some(
            (word) =>
              sourceWords.has(word) &&
              !["viero", "deutschland", "produkte"].includes(word),
          ),
      )
      .sort(
        (a, b) =>
          Number(b.path.startsWith("/kategorie/")) -
          Number(a.path.startsWith("/kategorie/")),
      )
      .slice(0, 3);
    for (const to of targets) {
      const key = `${from.path}:${to.path}`;
      if (!suggestions.has(key) && !suggestions.has(`${to.path}:${from.path}`))
        suggestions.set(key, {
          from: from.path,
          to: to.path,
          anchor: to.h1[0] || to.title,
          source: "context",
        });
    }
  }
  return [...suggestions.values()];
}
