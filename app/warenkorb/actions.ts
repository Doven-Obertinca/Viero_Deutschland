"use server";
import { submitOrderOnce } from "@/lib/shopware/order-submit";
import { paymentAllowed } from "@/lib/shopware/payment";
import { cookies } from "next/headers";
import { checkoutDetails } from "@/lib/shopware/checkout";
import { reviewCookie, reviewKey } from "@/lib/shopware/checkout-review";
import { readSessionToken } from "@/lib/shopware/session";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCart } from "@/lib/shopware/cart";
import { ShopwareError, storeRequest } from "@/lib/shopware/client";
import {
  mutateCart,
  cartMutationError,
  type CartMutation,
} from "@/lib/shopware/cart-mutations";
import { canPurchase, getCustomer } from "@/lib/shopware/account";
import { isShopwareId } from "@/lib/shopware/urls";
import { siteUrl } from "@/lib/seo";
export async function updateMiniCart(
  input: CartMutation,
): Promise<{ ok: boolean; message: string }> {
  let result;
  try {
    await mutateCart(input);
    result = {
      ok: true,
      message:
        input.mode === "remove" ? "Artikel entfernt." : "Menge aktualisiert.",
    };
  } catch (error) {
    result = { ok: false, message: cartMutationError(error) };
    console.error("[cart mutation]", {
      mode: input?.mode,
      code: error instanceof ShopwareError ? error.code : "VALIDATION",
      status: error instanceof ShopwareError ? error.status : undefined,
      message: result.message,
    });
  }
  (await cookies()).delete(reviewCookie);
  // Also reconcile ambiguous timeouts and Shopware quantity corrections.
  revalidatePath("/", "layout");
  return result;
}
export async function changeCart(form: FormData) {
  const result = await updateMiniCart({
    id: String(form.get("id")),
    mode: String(form.get("mode")) as CartMutation["mode"],
    quantity: Number(form.get("quantity")),
  });
  redirect(
    result.ok
      ? "/warenkorb"
      : `/warenkorb?fehler=1&hinweis=${encodeURIComponent(result.message)}`,
  );
}
export async function order(form: FormData) {
  const customer = await getCustomer();
  if (!canPurchase(customer)) redirect("/kasse");
  const cart = await getCart();
  if (
    !cart?.lineItems.length ||
    String(cart.price.totalPrice) !== form.get("total")
  )
    redirect("/warenkorb");
  const jar = await cookies();
  const key = reviewKey(
    await readSessionToken(),
    cart,
    await checkoutDetails(),
  );
  if (!key || jar.get(reviewCookie)?.value !== key)
    redirect("/kasse?schritt=zahlung");
  // Consume review before dispatch, including on an ambiguous network failure.
  jar.delete(reviewCookie);
  let id: string;
  try {
    id = await submitOrderOnce(key, async () => {
      const placed = await storeRequest(
        "/checkout/order",
        z.object({ id: z.string().refine(isShopwareId) }),
      );
      return placed.id;
    });
  } catch (error) {
    const definitive =
      error instanceof ShopwareError &&
      [
        "REJECTED",
        "CREDENTIALS",
        "NOT_FOUND",
        "THROTTLED",
        "CONFIGURATION",
      ].includes(error.code);
    redirect(definitive ? "/kasse?fehler=1" : "/kasse?fehler=unklar");
  }
  revalidatePath("/", "layout");
  jar.delete(reviewCookie);
  const paymentForm = new FormData();
  paymentForm.set("id", id);
  await pay(paymentForm);
}
export async function pay(form: FormData) {
  const id = String(form.get("id"));
  const customer = await getCustomer();
  if (!isShopwareId(id) || !customer || !canPurchase(customer))
    redirect("/kasse");
  const finish = new URL("/kasse/bestellung", siteUrl());
  finish.searchParams.set("id", id);
  let target: string;
  try {
    if (!(await paymentAllowed(id, customer)))
      throw new Error("Zahlung nicht verfügbar");
    target = await submitOrderOnce(`payment:${id}`, async () => {
      const result = await storeRequest(
        "/handle-payment",
        z.object({
          redirectURL: z.string().nullish(),
          redirectUrl: z.string().nullish(),
        }),
        {
          body: {
            orderId: id,
            finishUrl: finish.href,
            errorUrl: finish.href + "&fehler=1",
          },
        },
      );
      const provider = result.redirectURL || result.redirectUrl;
      if (provider && new URL(provider).protocol !== "https:")
        throw new ShopwareError("RESPONSE");
      return provider || finish.pathname + "?id=" + id + "&fertig=1";
    });
  } catch {
    redirect("/kasse/bestellung?id=" + id + "&fehler=1");
  }
  redirect(target);
}
