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
