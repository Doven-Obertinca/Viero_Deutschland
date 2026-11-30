import type { Metadata } from "next";

export type SearchParams = Record<string, string | string[] | undefined>;
export const noIndex: Metadata["robots"] = {
  index: false,
  follow: true,
  googleBot: { index: false, follow: true },
};
export function pageNumber(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^\d+$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 10000
    ? Number(raw)
    : 1;
}
export function listingPolicy(
  path: string,
  params: SearchParams,
  paginated = true,
) {
  const page = paginated ? pageNumber(params.page) : 1;
  // Tracking parameters don't create content. Unknown filters are conservative noindex.
  const filtered = Object.entries(params).some(
    ([key, value]) =>
      (key !== "page" || !paginated) &&
      !/^(utm_.*|gclid|fbclid|msclkid)$/.test(key) &&
      (Array.isArray(value) ? value.some(Boolean) : !!value),
  );
  return {
    page,
    path: `${path}${page > 1 ? `?page=${page}` : ""}`,
    ...(filtered ? { robots: noIndex } : {}),
  };
}
export function publicCategory(category: {
  active?: unknown;
  visible?: unknown;
  type?: unknown;
  childCount?: unknown;
}) {
  return (
    category.active !== false &&
    category.visible !== false &&
    (!category.type || category.type === "page")
  );
}
