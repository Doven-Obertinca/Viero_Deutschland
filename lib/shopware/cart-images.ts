import "server-only";
import { cache } from "react";
import { lineItemImage, type ImageLineItem } from "./media";
import { getProductsByIds } from "./products";

export const cartImages = cache(async (items: readonly ImageLineItem[]) => {
  const ids = items
    .filter((item) => !lineItemImage(item) && item.type === "product")
    .flatMap((item) => (item.referencedId ? [item.referencedId] : []));
  const products = ids.length
    ? await getProductsByIds([...new Set(ids)].sort().join(",")).catch(() => [])
    : [];
  return new Map(items.map((item) => [item.id, lineItemImage(item, products)]));
});
