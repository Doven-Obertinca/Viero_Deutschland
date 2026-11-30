import {
  listingPolicy,
  publicCategory,
  type SearchParams,
} from "@/lib/seo/policy";
import { JsonLd } from "@/components/seo/json-ld";
import { categorySchema, breadcrumbSchema } from "@/lib/seo/structured-data";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getCategory, getCategoryProducts } from "@/lib/shopware/categories";
import { getContext } from "@/lib/shopware/context";
import { isShopwareId } from "@/lib/shopware/urls";
import { ShopwareError } from "@/lib/shopware/client";
import { metadata as pageMetadata, plainText } from "@/lib/seo";
import { Container, Breadcrumbs } from "@/components/ui/primitives";
import { ProductGrid } from "@/components/product/products";
import { CommerceState } from "@/components/commerce-state";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!isShopwareId(id)) notFound();
  const policy = listingPolicy(`/kategorie/${id}`, await searchParams);
  let category, products;
  try {
    [category, products] = await Promise.all([
      getCategory(id),
      policy.page > 1
        ? getCategoryProducts(id, policy.page)
        : Promise.resolve(null),
    ]);
  } catch (error) {
    if (error instanceof ShopwareError && error.code === "NOT_FOUND")
      notFound();
    return { title: "Kategorie", robots: { index: false } };
  }
  if (!publicCategory(category) || (products && !products.elements.length))
    notFound();
  return {
    ...pageMetadata(
      category.translated?.metaTitle ||
        category.metaTitle ||
        category.translated?.name ||
        category.name ||
        "Kategorie",
      policy.path,
      plainText(
        category.translated?.metaDescription || category.metaDescription,
      ) ||
        `${category.translated?.name || category.name || "Kategorie"}: Produkte und verfügbare Varianten bei Viero Deutschland entdecken.`,
    ),
    ...(policy.robots ? { robots: policy.robots } : {}),
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!isShopwareId(id)) notFound();
  const policy = listingPolicy(`/kategorie/${id}`, await searchParams);
  const page = policy.page;
  let data;
  try {
    data = await Promise.all([
      getCategory(id),
      getCategoryProducts(id, page),
      getContext(),
    ]);
  } catch (error) {
    if (error instanceof ShopwareError && error.code === "NOT_FOUND")
      notFound();
    return (
      <Container>
        <h1>Kategorie</h1>
        <CommerceState error={error} />
      </Container>
    );
  }
  const [category, products, context] = data;
  if (!publicCategory(category) || (page > 1 && !products.elements.length))
    notFound();
  const name = category.translated?.name || category.name || "Kategorie";
  const description = plainText(category.translated?.description) || "";
  const intro =
    description.length > 280
      ? `${description.slice(0, 260).replace(/\s+\S*$/, "")}…`
      : description;
  return (
    <Container>
      <JsonLd data={categorySchema(name, policy.path, products.elements)} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Produkte", path: "/produkte" },
          { name, path: policy.path },
        ])}
      />
      <Breadcrumbs
        items={[{ label: "Produkte", href: "/produkte" }, { label: name }]}
      />
      <h1>{name}</h1>
      {intro && <p>{intro}</p>}
      <ProductGrid
        products={products.elements}
        currency={context.currency.isoCode}
        taxState={context.taxState}
      />
      <nav className="pagination" aria-label="Kategorieseiten">
        {page > 1 && <Link href={`?page=${page - 1}`}>Zurück</Link>}
        <span>Seite {page}</span>
        {(products.total
          ? page * 24 < products.total
          : products.elements.length === 24) && (
          <Link href={`?page=${page + 1}`}>Weiter</Link>
        )}
      </nav>
      {description.length > 280 && (
        <section aria-label={`Mehr zu ${name}`}>
          <h2>Informationen zu {name}</h2>
          <p>{description}</p>
        </section>
      )}
    </Container>
  );
}
