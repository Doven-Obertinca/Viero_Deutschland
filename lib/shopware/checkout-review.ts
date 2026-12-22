import "server-only";
import { createHash } from "node:crypto";
import type { getCart } from "./cart";
import type { checkoutDetails } from "./checkout";
import type { readSessionToken } from "./session";
export const reviewCookie = "viero-checkout-review";
export function reviewKey(
  token: Awaited<ReturnType<typeof readSessionToken>>,
  cart: Awaited<ReturnType<typeof getCart>>,
  details: Awaited<ReturnType<typeof checkoutDetails>>,
) {
  if (
    !token ||
    !cart?.lineItems.length ||
    details.currency !== "EUR" ||
    !Number.isFinite(cart.price.totalPrice) ||
    cart.price.totalPrice <= 0 ||
    !Number.isFinite(cart.price.netPrice) ||
    cart.price.netPrice < 0 ||
    cart.lineItems.some((item) => {
      const q = item.quantity,
        limits = item.quantityInformation;
      return (
        !Number.isSafeInteger(q) ||
        q < 1 ||
        (item.type === "product" &&
          (!item.price || item.price.totalPrice < 0)) ||
        (limits &&
          (q < limits.minPurchase ||
            q > (limits.maxPurchase ?? Infinity) ||
            (q - limits.minPurchase) % (limits.purchaseSteps ?? 1) !== 0))
      );
    }) ||
    ![details.billing, details.shipping].every((id) =>
      details.addresses.some((a) => a.id === id),
    ) ||
    Object.values(cart.errors ?? {}).some(
      (error) =>
        !error ||
        typeof error !== "object" ||
        !("blockOrder" in error) ||
        error.blockOrder !== false,
    ) ||
    !details.methods[0].some((m) => m.id === details.payment) ||
    !details.methods[1].some((m) => m.id === details.delivery)
  )
    return null;
  return createHash("sha256")
    .update(
      JSON.stringify([
        token,
        cart.lineItems.map((item) => ({
          id: item.id,
          referencedId: item.referencedId,
          type: item.type,
          label: item.label,
          quantity: item.quantity,
          price: item.price,
          productNumber: item.payload?.productNumber,
          options: item.payload?.options,
        })),
        cart.price,
        details.currency,
        cart.deliveries,
        details.addresses.filter((a) =>
          [details.billing, details.shipping].includes(a.id),
        ),
        details.billing,
        details.shipping,
        details.delivery,
        details.payment,
      ]),
    )
    .digest("hex");
}

// Validate Shopware's EUR breakdown, never substitute a calculated payable price.
export function validOrderPrice(
  cart: NonNullable<Awaited<ReturnType<typeof getCart>>>,
  personal: boolean,
) {
  const { taxStatus, totalPrice, netPrice, calculatedTaxes } = cart.price;
  if (
    !taxStatus ||
    !["gross", "net", "tax-free"].includes(taxStatus) ||
    (personal && taxStatus !== "gross")
  )
    return false;
  const taxes = calculatedTaxes.reduce((sum, row) => sum + row.tax, 0);
  return (
    totalPrice > 0 &&
    netPrice >= 0 &&
    Math.abs(totalPrice - netPrice - taxes) <= 0.010001 &&
    cart.lineItems.every((item) => !!item.price) &&
    cart.deliveries.every((delivery) => delivery.shippingCosts.totalPrice >= 0)
  );
}
