import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);
test("audit and review CLIs generate an escaped offline dashboard and reversible approvals without production writes", async () => {
  let origin = "";
  const methods: string[] = [];
  const server = createServer((request, response) => {
    methods.push(request.method || "");
    const path = request.url || "/";
    if (path === "/robots.txt") {
      response.end(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml`);
      return;
    }
    if (path === "/sitemap.xml") {
      response.setHeader("Content-Type", "application/xml");
      response.end(
        `<urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/kategorie/a</loc></url></urlset>`,
      );
      return;
    }
    response.setHeader("Content-Type", "text/html");
    const title = path === "/" ? "&lt;script&gt;unsafe&lt;/script&gt;" : "";
    response.end(
      `<html><title>${title}</title><meta name="description" content="Dokumentierter Text"><link rel="canonical" href="${origin}${path}"><h1>Kalkputz Informationen</h1><a href="/kategorie/a">Material</a><a href="/konto">Konto</a></html>`,
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://127.0.0.1:${address.port}`;
  const dir = await mkdtemp(join(tmpdir(), "viero-seo-cli-"));
  const run = async (script: string, args: string[]) =>
    exec(
      process.execPath,
      [
        "--import",
        createRequire(resolve("package.json")).resolve("tsx"),
        resolve(script),
        ...args,
      ],
      {
        cwd: dir,
        env: { ...process.env, SEO_AUDIT_MAX_PAGES: "10" },
        timeout: 30000,
      },
    );
  try {
    await run("scripts/seo-audit.ts", [origin]);
    const report = JSON.parse(
      await readFile(join(dir, ".seo-reports/audit.json"), "utf8"),
    );
    assert.equal(report.scope.pages, 3);
    assert.equal(report.search, null);
    assert.ok(
      report.findings.some(
        (item: { code: string }) => item.code === "missing-title",
      ),
    );
    assert.ok(methods.every((method) => method === "GET"));
    const dashboard = await readFile(
      join(dir, ".seo-reports/dashboard.html"),
      "utf8",
    );
    assert.ok(!dashboard.includes("<script>unsafe</script>"));
    const workflow = JSON.parse(
      await readFile(join(dir, ".seo-reports/workflow.json"), "utf8"),
    );
    assert.equal(workflow.events.length, 0);
    const id = workflow.suggestions[0].id;
    await run("scripts/seo-review.ts", ["approved", id, "Testredaktion"]);
    await run("scripts/seo-review.ts", ["export"]);
    assert.equal(
      JSON.parse(
        await readFile(
          join(dir, ".seo-reports/approved-metadata.json"),
          "utf8",
        ),
      ).length,
      1,
    );
    await run("scripts/seo-review.ts", ["rolled-back", id, "Testredaktion"]);
    await run("scripts/seo-review.ts", ["export"]);
    assert.equal(
      JSON.parse(
        await readFile(
          join(dir, ".seo-reports/approved-metadata.json"),
          "utf8",
        ),
      ).length,
      0,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(dir, { recursive: true, force: true });
  }
});
