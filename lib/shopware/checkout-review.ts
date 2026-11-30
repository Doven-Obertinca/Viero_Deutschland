import "server-only";
import { createHash } from "node:crypto";
import { getCart } from "./cart";
import { checkoutDetails } from "./checkout";
import { readSessionToken } from "./session";
export const reviewCookie = "viero-checkout-review";
export function reviewKey(
  token: Awaited<ReturnType<typeof readSessionToken>>,
  cart: Awaited<ReturnType<typeof getCart>>,
  details: Awaited<ReturnType<typeof checkoutDetails>>,
) {
  if (
    !token ||
    !cart?.lineItems.length ||
    !details.methods[0].some((m) => m.id === details.payment) ||
    !details.methods[1].some((m) => m.id === details.delivery)
  )
    return null;
  return createHash("sha256")
    .update(
      JSON.stringify([
        token,
        cart.lineItems,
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
