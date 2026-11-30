import { readFile, mkdir, writeFile } from "node:fs/promises";
import type { Snapshot } from "../lib/seo/audit";
async function main() {
  const [beforeFile, afterFile] = process.argv.slice(2);
  if (!beforeFile || !afterFile)
    throw new Error("Usage: npm run seo:compare -- BEFORE.json AFTER.json");
  const before = JSON.parse(await readFile(beforeFile, "utf8")) as {
    origin: string;
    pages: Snapshot[];
    vitals: unknown;
  };
  const after = JSON.parse(await readFile(afterFile, "utf8")) as typeof before;
  if (
    before.origin !== after.origin ||
    !Array.isArray(before.pages) ||
    !Array.isArray(after.pages)
  )
    throw new Error("Compare reports for the same origin");
  const comparisons = after.pages.flatMap((page) => {
    const previous = before.pages.find((item) => item.path === page.path);
    if (!previous || previous.status !== 200 || page.status !== 200) return [];
    return [
      {
        path: page.path,
        htmlBytesBefore: previous.bytes,
        htmlBytesAfter: page.bytes,
        htmlBytesDelta: page.bytes - previous.bytes,
        requestMsBefore: previous.elapsedMs,
        requestMsAfter: page.elapsedMs,
        requestMsDelta: page.elapsedMs - previous.elapsedMs,
      },
    ];
  });
  await mkdir(".seo-reports", { recursive: true, mode: 0o700 });
  await writeFile(
    ".seo-reports/comparison.json",
    JSON.stringify(
      {
        caution:
          "Single-request lab samples; no field CWV or causal performance improvement inferred. Repeat under matched conditions.",
        comparisons,
        fieldData: {
          before: before.vitals || null,
          after: after.vitals || null,
        },
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  console.log(
    `Compared ${comparisons.length} matching URLs; see .seo-reports/comparison.json`,
  );
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Comparison failed");
  process.exitCode = 1;
});
