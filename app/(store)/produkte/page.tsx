import { listingPolicy, type SearchParams } from "@/lib/seo/policy";
import { getCatalogProducts } from "@/lib/shopware/products";
import { getContext } from "@/lib/shopware/context";
import { Container } from "@/components/ui/primitives";
import { CommerceState } from "@/components/commerce-state";
import { metadata as pageMetadata } from "@/lib/seo";
import { ProductCatalog } from "@/components/product/product-catalog";
import { projectSelection } from "@/lib/catalog/project-choices";
import { buildCatalog } from "@/lib/catalog/filters";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const policy = listingPolicy("/produkte", await searchParams, false);
  return {
    ...pageMetadata(
      "Wandbeschichtungen und Produkte",
      policy.path,
      "Viero Produkte und dekorative Wandbeschichtungen entdecken. Materialien vergleichen und verfügbare Varianten im Katalog finden.",
    ),
    ...(policy.robots ? { robots: policy.robots } : {}),
  };
}
export default async function Products({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; bereich?: string | string[] }>;
}) {
  const { q, bereich } = await searchParams;
  const project = Array.isArray(bereich) ? bereich[0] : bereich;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  let data;
  try {
    data = await Promise.all([getCatalogProducts(), getContext()]);
  } catch (error) {
    return (
      <Container>
        <h1>Produkte</h1>
        <CommerceState error={error} />
      </Container>
    );
  }
  const [products, context] = data;
  const items = buildCatalog(products);
  return (
    <ProductCatalog
      key={`${query}:${project ?? ""}`}
      initialSelection={projectSelection(project)}
      initialQuery={query}
      items={items}
      currency={context.currency.isoCode}
      taxState={context.taxState}
    />
  );
}
