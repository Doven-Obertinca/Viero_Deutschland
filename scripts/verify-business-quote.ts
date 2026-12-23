import {
  classifyCustomer,
  type CustomerClassificationInput,
} from "../lib/shopware/customer-classification";

// Compare isolated Shopware fixtures on the same tax basis, without promotions.
// Never calculate or substitute a storefront price from this acceptance check.
export function verifyQuote(
  customer: CustomerClassificationInput,
  quote: {
    standardCents: number;
    productCents: number;
    thresholdBasisCents: number;
    standardShippingCents: number;
    shippingCents: number;
    country: string;
  },
  policy: "standard" | "future-business-benefits" = "standard",
) {
  const profile = classifyCustomer(customer);
  if (profile === "ineligible") return false;
  const benefits =
    policy === "future-business-benefits" && profile === "approved-business";
  const {
    standardCents,
    productCents,
    thresholdBasisCents,
    standardShippingCents,
    shippingCents,
    country,
  } = quote;
  if (
    ![
      standardCents,
      productCents,
      thresholdBasisCents,
      standardShippingCents,
      shippingCents,
    ].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !standardCents
  )
    return false;
  const free = benefits && country === "DE" && thresholdBasisCents >= 100_000;
  return (
    productCents ===
      (benefits ? Math.round((standardCents * 85) / 100) : standardCents) &&
    shippingCents === (free ? 0 : standardShippingCents)
  );
}
