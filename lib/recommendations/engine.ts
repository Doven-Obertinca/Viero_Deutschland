import { productImage } from "../shopware/media";
import { productName, productPath } from "../shopware/urls";
import type {
  ProjectContext,
  Recommendation,
  RecommendationView,
} from "./types";

const order = { required: 0, accessory: 1, enhancement: 2, discovery: 3 };
export function rankRecommendations(
  candidates: Recommendation[],
  excluded: ReadonlySet<string>,
  limit = 4,
): Recommendation[] {
  const seen = new Set<string>();
  return candidates
    .filter(({ product, compatibility, kind }) => {
      const max = product.calculatedMaxPurchase;
      return (
        !excluded.has(product.id) &&
        !excluded.has(product.parentId || product.id) &&
        product.active !== false &&
        product.available === true &&
        !(
          product.isCloseout === true &&
          (product.availableStock ?? product.stock ?? 0) <= 0
        ) &&
        (typeof max !== "number" ||
          max >= (Number(product.minPurchase) || 1)) &&
        !!product.calculatedPrice &&
        Number.isFinite(product.calculatedPrice.unitPrice) &&
        product.calculatedPrice.unitPrice >= 0 &&
        (kind === "discovery" ||
          kind === "enhancement" ||
          compatibility === "verified")
      );
    })
    .sort(
      (a, b) =>
        order[a.kind] - order[b.kind] ||
        b.priority - a.priority ||
        a.product.id.localeCompare(b.product.id),
    )
    .filter(({ product }) => {
      const family = product.parentId || product.id;
      if (seen.has(family)) return false;
      seen.add(family);
      return true;
    })
    .slice(0, limit);
}
export function recommendationView(
  item: Recommendation,
  currency: string,
  taxState?: string,
): RecommendationView {
  const { product, ...metadata } = item;
  return {
    ...metadata,
    id: product.id,
    familyId: product.parentId || product.id,
    name: productName(product),
    href: productPath(product),
    image: productImage(product),
    price: product.calculatedPrice!.unitPrice,
    currency,
    taxState,
    quantity: Number(product.minPurchase) || 1,
    available: product.available === true,
    requiresSelection: !!product.childCount,
    options:
      product.options?.map((option) => option.name || "").filter(Boolean) ?? [],
  };
}
const terms: Record<string, string[]> = {
  Innenwand: ["innenwand", "innenbereich", "interior", "interne"],
  Akzentwand: ["akzentwand", "feature wall"],
  Gewerbefläche: ["gewerbe", "commercial"],
  Mineralisch: ["mineralisch", "mineral"],
  Betonoptik: ["beton", "cement"],
  Metallic: ["metallic", "metall"],
  Strukturiert: ["struktur", "texture"],
};
export function projectScore(
  item: Pick<RecommendationView, "applications">,
  context?: ProjectContext,
) {
  if (!context) return 0;
  const metadata = item.applications.join(" ").toLocaleLowerCase("de");
  return [context.area, context.finish].reduce(
    (score, selection) =>
      score +
      ((terms[selection] ?? []).some((term) => metadata.includes(term))
        ? 1
        : 0),
    0,
  );
}
