import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import {
  auditSnapshots,
  inspectHtml,
  linkRecommendations,
  decode,
  type Snapshot,
} from "../lib/seo/audit";
import { keywordMap } from "../lib/seo/keywords";
import {
  makeSuggestion,
  workflowSchema,
  type Workflow,
} from "../lib/seo/workflow";
import { searchSummary, vitalsSummary } from "../lib/seo/measurement";

async function main() {
  const origin = new URL(process.argv[2] || "http://localhost:3000");
  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error(
      "Provide a storefront HTTP(S) origin without credentials, path or query",
    );
  if (
    origin.protocol === "http:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  )
    throw new Error("Remote auditing requires HTTPS");
  const max = Number(process.env.SEO_AUDIT_MAX_PAGES || 100);
  if (!Number.isInteger(max) || max < 1 || max > 1000)
    throw new Error("SEO_AUDIT_MAX_PAGES must be 1–1000");
  const dir = resolve(".seo-reports");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lock = resolve(dir, ".review-lock");
  await mkdir(lock);
  try {
    const eligible = (path: string) =>
      /^\/(?:$|produkte(?:\?|$)|produkt\/|kategorie\/|ratgeber\/|informationen\/|ueber-uns$|kontakt$|showroom$|akademie$|toenung$|raumvisualisierer$)/.test(
        path,
      ) && path.length <= 1000;
    async function read(path: string) {
      const start = performance.now();
      const redirects: string[] = [];
      let current = new URL(path, origin);
      const visited = new Set<string>();
      for (let hop = 0; hop <= 5; hop++) {
        if (current.origin !== origin.origin || visited.has(current.href))
          throw new Error("Unsafe or cyclic redirect");
        visited.add(current.href);
        const response = await fetch(current, {
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
          headers: {
            "User-Agent": "VieroSEOAudit/1.0 (read-only repository tool)",
          },
        });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          redirects.push(current.pathname + current.search);
          current = new URL(response.headers.get("location") || "", current);
          continue;
        }
        // Stream with a hard response-size ceiling, including chunked responses.
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        if (reader)
          while (true) {
            const result = await reader.read();
            if (result.done) break;
            bytes += result.value.byteLength;
            if (bytes > 8_000_000) {
              await reader.cancel();
              throw new Error("Response exceeds audit size limit");
            }
            chunks.push(result.value);
          }
        return {
          response,
          html: Buffer.concat(chunks).toString("utf8"),
          redirects,
          elapsedMs: performance.now() - start,
        };
      }
      throw new Error("Redirect limit exceeded");
    }
    const queue = new Set<string>(["/", "/produkte"]);
    const sitemapPaths = new Set<string>();
    const operational: string[] = [];
    try {
      const { html, response } = await read("/sitemap.xml");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      for (const match of html.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)) {
        const url = new URL(decode(match[1].trim()));
        if (
          url.origin === origin.origin &&
          eligible(url.pathname) &&
          !url.search
        ) {
          sitemapPaths.add(url.pathname);
          queue.add(url.pathname);
        }
      }
      if (!sitemapPaths.size)
        operational.push(
          "Sitemap contains no eligible URLs for this origin; check SITE_URL",
        );
    } catch {
      operational.push(
        "Sitemap unavailable or invalid; catalog coverage is incomplete",
      );
    }
    try {
      const { html, response } = await read("/robots.txt");
      if (!response.ok || !/^Sitemap:/im.test(html))
        operational.push("robots.txt unavailable or missing Sitemap directive");
    } catch {
      operational.push("robots.txt could not be inspected");
    }
    const pages: Snapshot[] = [];
    const seen = new Set<string>();
    while (pages.length < max) {
      const batch = [...queue]
        .filter((path) => !seen.has(path))
        .slice(0, Math.min(4, max - pages.length));
      if (!batch.length) break;
      batch.forEach((path) => seen.add(path));
      const results = await Promise.all(
        batch.map(async (path) => {
          try {
            const { html, response, redirects, elapsedMs } = await read(path);
            return {
              ...inspectHtml(
                path,
                html,
                origin.origin,
                response.status,
                response.headers,
              ),
              redirects,
              elapsedMs,
              sitemap: sitemapPaths.has(path),
            };
          } catch {
            operational.push(
              `Fetch failed: ${path}; failure is not evidence of an HTTP 404`,
            );
            return {
              ...inspectHtml(path, "", origin.origin, 0),
              sitemap: sitemapPaths.has(path),
            };
          }
        }),
      );
      for (const page of results) {
        pages.push(page);
        for (const path of page.links)
          if (eligible(path) && queue.size < max * 5) queue.add(path);
      }
    }
    const findings = auditSnapshots(pages, origin.origin);
    let linkOverrides: { from: string; to: string; anchor: string }[] = [];
    if (process.env.SEO_LINK_OVERRIDES) {
      linkOverrides = z
        .array(
          z.object({
            from: z.string().regex(/^\/(?!\/)[^?#]*$/),
            to: z.string().regex(/^\/(?!\/)[^?#]*$/),
            anchor: z.string().min(1).max(200),
          }),
        )
        .max(1000)
        .parse(
          JSON.parse(await readFile(process.env.SEO_LINK_OVERRIDES, "utf8")),
        );
    }
    let workflow: Workflow;
    try {
      workflow = workflowSchema.parse(
        JSON.parse(await readFile(resolve(dir, "workflow.json"), "utf8")),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      workflow = { version: 1, suggestions: [], events: [] };
    }
    for (const page of pages.filter(
      (page) => page.status === 200 && !page.noindex,
    )) {
      const title = page.h1[0];
      if (!title) continue;
      for (const field of ["title", "description"] as const) {
        if (page[field]) continue;
        const item = makeSuggestion({
          path: page.path.split("?")[0],
          field,
          before: page[field],
          after:
            field === "title"
              ? `${title} | Viero Deutschland`
              : `${title}: Informationen und verfügbare Angebote bei Viero Deutschland entdecken.`,
          reason:
            "Missing metadata. Editorial review and source verification required.",
        });
        if (
          !workflow.suggestions.some((existing) => existing.id === item.id) &&
          workflow.suggestions.length < 1000
        )
          workflow.suggestions.push(item);
      }
    }
    let search: unknown = null,
      vitals: unknown = null;
    if (process.env.SEO_GSC_EXPORT)
      search = searchSummary(
        JSON.parse(await readFile(process.env.SEO_GSC_EXPORT, "utf8")),
      );
    if (process.env.SEO_VITALS_EXPORT)
      vitals = vitalsSummary(
        JSON.parse(await readFile(process.env.SEO_VITALS_EXPORT, "utf8")),
      );
    const report = {
      generatedAt: new Date().toISOString(),
      origin: origin.origin,
      scope: {
        pages: pages.length,
        queued: queue.size,
        limit: max,
        complete: !operational.length && seen.size === queue.size,
        operational,
      },
      findings,
      links: linkRecommendations(pages, linkOverrides),
      keywords: keywordMap,
      search,
      vitals,
      aiReadiness: [
        {
          check: "Crawlable public content",
          status: pages.some((page) => page.status === 200 && !page.noindex)
            ? "observed-in-sample"
            : "needs-review",
        },
        {
          check: "Structured data",
          status: findings.some((item) =>
            /schema|json-ld|offer/.test(item.code),
          )
            ? "needs-review"
            : "local-checks-only",
        },
        {
          check: "Answer clarity and technical accuracy",
          status: "human-editorial-review-required",
        },
        {
          check: "Entity consistency and source credibility",
          status: "human-source-review-required",
        },
        {
          check: "AI crawler CDN access and training preferences",
          status: "owner-infrastructure-review-required",
        },
      ],
      pages,
    };
    const esc = (value: unknown) =>
      String(value).replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char]!,
      );
    const dashboard = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex,nofollow"><title>Viero SEO Audit</title>
<style>body{font:16px system-ui;max-width:1200px;margin:32px auto;padding:24px;color:#18241c;background:#f7f6f0}table{border-collapse:collapse;width:100%;background:white}td,th{padding:12px;text-align:left;border:1px solid #ccc;overflow-wrap:anywhere}h2{margin-top:40px}.error{color:#9a1717}pre{white-space:pre-wrap}a{color:#205b35}</style>
<h1>Viero SEO Audit</h1><p>${esc(report.generatedAt)} · ${esc(origin.origin)} · ${pages.length} Seiten geprüft</p><p>Lokaler Bericht. Keine öffentliche Administration, kein offizieller KI-Ranking-Score. Begrenzte Stichprobe: ${esc(report.scope.complete ? "alle entdeckten URLs geprüft" : "unvollständig")}.</p>
<h2>Betrieb und Abdeckung</h2><ul>${operational.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
<h2>SEO-Befunde</h2><table><thead><tr><th>Priorität</th><th>Seite</th><th>Prüfung</th><th>Befund</th></tr></thead><tbody>${findings.map((item) => `<tr><td class="${item.severity}">${esc(item.severity)}</td><td>${esc(item.path)}</td><td>${esc(item.code)}</td><td>${esc(item.detail)}</td></tr>`).join("")}</tbody></table>
<h2>Interne Links: redaktionelle Vorschläge</h2><pre>${esc(JSON.stringify(report.links, null, 2))}</pre>
<h2>Produktseiten</h2><table><tr><th>URL</th><th>Status</th><th>HTML-Antwort ms (Lab)</th><th>HTML-Bytes</th></tr>${pages
      .filter((page) => page.path.startsWith("/produkt/"))
      .map(
        (page) =>
          `<tr><td>${esc(page.path)}</td><td>${page.status}</td><td>${Math.round(page.elapsedMs)}</td><td>${page.bytes}</td></tr>`,
      )
      .join("")}</table>
<h2>KI-Suche: technische Bereitschaft</h2><pre>${esc(JSON.stringify(report.aiReadiness, null, 2))}</pre>
<h2>Suchleistung und Core Web Vitals</h2><pre>${esc(JSON.stringify({ search, vitals }, null, 2))}</pre><p>Keine Daten bedeutet unbekannt. HTML-Antwortzeit ist weder LCP noch INP oder CLS. KI-Referrals und Zitate sind nicht vollständig messbar.</p>
<h2>Keyword-Intelligenz: vorläufig</h2><table><tr><th>Cluster</th><th>Keyword</th><th>Intent</th><th>Primäre URL</th><th>Evidenz</th></tr>${keywordMap.map((item) => `<tr><td>${esc(item.cluster)}</td><td>${esc(item.keyword)}</td><td>${esc(item.intent)}</td><td>${esc(item.primaryTargetUrl || "Noch zu verifizieren")}</td><td>${esc(item.evidenceSource)}</td></tr>`).join("")}</table>
<h2>Metadatenvorschläge</h2><p>${workflow.suggestions.length} lokale Vorschläge. Vorschau/Freigabe/Rollback mit npm run seo:review. Veröffentlichung erfolgt ausschließlich nach manueller Übernahme in Shopware.</p></html>`;
    await writeFile(
      resolve(dir, "audit.json"),
      JSON.stringify(report, null, 2),
      { mode: 0o600 },
    );
    await writeFile(resolve(dir, "dashboard.html"), dashboard, { mode: 0o600 });
    await writeFile(
      resolve(dir, "keyword-map.json"),
      JSON.stringify(keywordMap, null, 2),
      { mode: 0o600 },
    );
    await writeFile(
      resolve(dir, "workflow.json"),
      JSON.stringify(workflowSchema.parse(workflow), null, 2),
      { mode: 0o600 },
    );
    console.log(
      `Audited ${pages.length} pages; ${findings.length} findings. Open .seo-reports/dashboard.html. Coverage: ${report.scope.complete ? "discovered sample complete" : "incomplete"}.`,
    );
    if (
      process.env.SEO_AUDIT_STRICT === "1" &&
      (findings.some((item) => item.severity === "error") ||
        !report.scope.complete)
    )
      process.exitCode = 1;
  } finally {
    const { rm } = await import("node:fs/promises");
    await rm(lock, { recursive: true });
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "SEO tool failed");
  process.exitCode = 1;
});
