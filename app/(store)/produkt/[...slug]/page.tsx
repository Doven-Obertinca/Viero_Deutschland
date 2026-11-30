import { JsonLd } from "@/components/seo/json-ld";
import { productSchema, breadcrumbSchema } from "@/lib/seo/structured-data";
import { Suspense } from "react";
import { RecommendationSection } from "@/components/recommendations/recommendation-section";
import { TextLink } from "@/components/ui/primitives";
import { approvedTextures } from "@/lib/visualizer/approvals";
import { visualizerPath } from "@/lib/visualizer/model";
import { notFound, permanentRedirect } from "next/navigation";
import { getProduct, getVariants } from "@/lib/shopware/products";
import { getContext } from "@/lib/shopware/context";
import { resolveProductId } from "@/lib/shopware/resolve";
import { productName, productPath } from "@/lib/shopware/urls";
import { ShopwareError } from "@/lib/shopware/client";
import { productMetadata, plainText } from "@/lib/seo";
import {
  ProductResources,
  ProductDownloads,
} from "@/components/product/product-resources";
import { ProductExperience } from "@/components/product/product-experience";
import { Container, Breadcrumbs } from "@/components/ui/primitives";
import { CommerceState } from "@/components/commerce-state";
export const dynamic = "force-dynamic";
function interactiveProduct(p: import("@/lib/shopware/types").Product) {
  return {
    id: p.id,
    productNumber: p.productNumber,
    parentId: p.parentId,
    name: p.name,
    translated: {
      name: p.translated?.name,
      description: p.translated?.description,
    },
    cover: p.cover,
    media: p.media,
    options: p.options,
    calculatedPrice: p.calculatedPrice,
    available: p.available,
    deliveryTime: p.deliveryTime,
    manufacturer: p.manufacturer,
    minPurchase: p.minPurchase,
    maxPurchase: p.maxPurchase,
    calculatedMaxPurchase: p.calculatedMaxPurchase,
    purchaseSteps: p.purchaseSteps,
    childCount: p.childCount,
  };
}
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  let id, product;
  try {
    id = await resolveProductId(slug);
    if (id) product = await getProduct(id);
  } catch (error) {
    if (error instanceof ShopwareError && error.code === "NOT_FOUND")
      notFound();
    return { title: "Produkt", robots: { index: false } };
  }
  if (!product) notFound();
  if (slug.join("/") !== product.id) permanentRedirect(productPath(product));
  return productMetadata(product);
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  let id, product, context, variants;
  try {
    id = await resolveProductId(slug);
    if (id) {
      [product, context] = await Promise.all([getProduct(id), getContext()]);
      variants = product.childCount
        ? (await getVariants(product.id)).elements
        : product.parentId
          ? (await getVariants(product.parentId)).elements
          : [];
    }
  } catch (error) {
    if (error instanceof ShopwareError && error.code === "NOT_FOUND")
      notFound();
    return (
      <Container>
        <CommerceState error={error} />
      </Container>
    );
  }
  if (!product || !context) notFound();
  if (slug.join("/") !== product.id) permanentRedirect(productPath(product));
  const name = productName(product);
  const structured = productSchema(product, context.currency.isoCode);
  return (
    <>
      <Container>
        <Breadcrumbs
          items={[{ label: "Produkte", href: "/produkte" }, { label: name }]}
        />
      </Container>
      <ProductExperience
        product={interactiveProduct(product)}
        variants={(variants || []).map(interactiveProduct)}
        currency={context.currency.isoCode}
        taxState={context.taxState}
        description={plainText(product.translated?.description) || ""}
        recommendations={
          <Suspense fallback={null}>
            <RecommendationSection sourceIds={[product.id]} />
          </Suspense>
        }
        imageDownloads={<ProductDownloads product={product} />}
      >
        {approvedTextures[product.id] && (
          <Container>
            <TextLink href={`${visualizerPath}?produkt=${product.id}`}>
              An meiner Wand ansehen
            </TextLink>
          </Container>
        )}
        <ProductResources product={product} />
      </ProductExperience>
      <JsonLd data={structured} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Produkte", path: "/produkte" },
          { name, path: productPath(product) },
        ])}
      />
    </>
  );
}
