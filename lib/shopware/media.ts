import type { Product } from "./types";

export function imageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      /\.(pdf|mp4|webm|mov|zip)(?:$)/i.test(url.pathname)
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
function mediaImage(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const data = value as { url?: unknown; mimeType?: unknown; media?: unknown };
  if (typeof data.mimeType === "string" && !data.mimeType.startsWith("image/"))
    return null;
  return imageUrl(data.url) || (data.media ? mediaImage(data.media) : null);
}
export function productImages(product: Pick<Product, "cover" | "media">) {
  const media = [
    product.cover?.media,
    ...(product.media ?? []).map((entry) => entry.media),
  ];
  return media
    .filter(
      (entry): entry is NonNullable<typeof entry> =>
        !!entry && !!mediaImage(entry),
    )
    .filter(
      (entry, index, list) =>
        list.findIndex((other) => other.url === entry.url) === index,
    );
}
export function productImage(
  product: Pick<Product, "cover" | "media">,
): string | null {
  return productImages(product)[0]?.url ?? null;
}
export type ImageLineItem = {
  id: string;
  referencedId?: string | null;
  type?: string;
  cover?: unknown;
  payload?: { cover?: unknown; image?: unknown } | null;
};
export function lineItemImage(
  item: ImageLineItem,
  products: readonly Product[] = [],
): string | null {
  const direct =
    mediaImage(item.cover) ||
    mediaImage(item.payload?.cover) ||
    mediaImage(item.payload?.image);
  if (direct) return direct;
  // Never substitute a parent, sibling variant, or a name match.
  const product = products.find((product) => product.id === item.referencedId);
  return product ? productImage(product) : null;
}
