import { mkdir, writeFile } from "node:fs/promises";
import { getCatalogProducts } from "../lib/shopware/products";
import { getContext } from "../lib/shopware/context";
import { merchantPreview } from "../lib/seo/merchant";
async function main() {
  const [products, context] = await Promise.all([
    getCatalogProducts(),
    getContext(),
  ]);
  const { xml, ...review } = merchantPreview(
    products,
    context.currency.isoCode,
    context.taxState,
  );
  await mkdir(".seo-reports", { recursive: true, mode: 0o700 });
  await writeFile(".seo-reports/merchant-preview.xml", xml, { mode: 0o600 });
  await writeFile(
    ".seo-reports/merchant-review.json",
    JSON.stringify(review, null, 2),
    { mode: 0o600 },
  );
  console.log(
    `Created local preview with ${review.count} items; ${review.rejected.length} excluded. Not submitted. Complete all manualChecks before using Merchant Center.`,
  );
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "SEO tool failed");
  process.exitCode = 1;
});
