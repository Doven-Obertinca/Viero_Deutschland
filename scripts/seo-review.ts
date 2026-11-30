import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";
import {
  approvedExport,
  reviewSuggestions,
  workflowSchema,
} from "../lib/seo/workflow";
async function main() {
  const dir = resolve(".seo-reports");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const [action, ids, actor] = process.argv.slice(2);
  if (
    !["preview", "approved", "rejected", "rolled-back", "export"].includes(
      action,
    )
  )
    throw new Error(
      "Usage: npm run seo:review -- preview | approved|rejected|rolled-back ID[,ID] ACTOR | export",
    );
  const lock = resolve(dir, ".review-lock");
  await mkdir(lock); // Exclusive local writer; prevents lost audit history.
  try {
    const workflow = workflowSchema.parse(
      JSON.parse(await readFile(resolve(dir, "workflow.json"), "utf8")),
    );
    if (action === "preview") console.log(JSON.stringify(workflow, null, 2));
    else if (action === "export") {
      await writeFile(
        resolve(dir, "approved-metadata.json"),
        JSON.stringify(approvedExport(workflow), null, 2),
        { mode: 0o600 },
      );
      console.log(
        "Exported approved suggestions. No storefront or Shopware content changed.",
      );
    } else {
      const next = reviewSuggestions(
        workflow,
        (ids || "").split(","),
        action as "approved" | "rejected" | "rolled-back",
        actor || "",
      );
      await writeFile(
        resolve(dir, "workflow.tmp"),
        JSON.stringify(next, null, 2),
        { mode: 0o600 },
      );
      await rename(resolve(dir, "workflow.tmp"), resolve(dir, "workflow.json"));
      console.log(
        "Local review history updated. No storefront or Shopware content changed.",
      );
    }
  } finally {
    await rm(lock, { recursive: true });
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "SEO tool failed");
  process.exitCode = 1;
});
