"use server";
import { cardChoice } from "@/lib/shopware/submission-store";
import { paymentKind } from "@/lib/shopware/payment-methods";
import { releasePolicy } from "@/lib/release";
import { cookies } from "next/headers";
import { checkoutDetails } from "@/lib/shopware/checkout";
import {
  reviewCookie,
  reviewKey,
  validOrderPrice,
} from "@/lib/shopware/checkout-review";
import { readSessionToken } from "@/lib/shopware/session";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCart } from "@/lib/shopware/cart";
import { createReviewedOrder, initiatePayment } from "@/lib/shopware/purchase";
import { ShopwareError } from "@/lib/shopware/client";
import {
  mutateCart,
  cartMutationError,
  type CartMutation,
} from "@/lib/shopware/cart-mutations";
import {
  canCheckout,
  getCheckoutCustomer,
  hasBusinessPrivileges,
} from "@/lib/shopware/account";
import { isShopwareId } from "@/lib/shopware/urls";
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
  if (!releasePolicy().writes) redirect("/kasse");
  const customer = await getCheckoutCustomer();
  if (!customer || !canCheckout(customer) || form.get("terms") !== "on")
    redirect("/kasse");
  const cart = await getCart();
  if (
    !cart?.lineItems.length ||
    !validOrderPrice(cart, !hasBusinessPrivileges(customer)) ||
    String(cart.price.totalPrice) !== form.get("total")
  )
    redirect("/warenkorb");
  const jar = await cookies();
  const token = await readSessionToken();
  const details = await checkoutDetails();
  const key = reviewKey(token, cart, details);
  if (!key || jar.get(reviewCookie)?.value !== key)
    redirect("/kasse?schritt=zahlung");
  const method = details.methods[0].find((m) => m.id === details.payment);
  const card = method && paymentKind(method) === "card";
  const choice = card && token ? await cardChoice(token, key) : undefined;
  if (card && !choice) redirect("/kasse?schritt=zahlung");
  // Consume review before dispatch, including on an ambiguous network failure.
  jar.delete(reviewCookie);
  let id: string;
  try {
    id = await createReviewedOrder(key, details.payment);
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
  if (choice && token) {
    await cardChoice(token, id, choice).catch(() => undefined);
    redirect("/kasse/bestellung?id=" + id);
  }
  const paymentForm = new FormData();
  paymentForm.set("id", id);
  await pay(paymentForm);
}
export async function pay(form: FormData) {
  if (!releasePolicy().writes) redirect("/kasse");
  const id = String(form.get("id"));
  const customer = await getCheckoutCustomer();
  if (!isShopwareId(id) || !customer || !canCheckout(customer))
    redirect("/kasse");
  let target: string;
  try {
    target = await initiatePayment(id, customer);
  } catch {
    redirect("/kasse/bestellung?id=" + id + "&fehler=1");
  }
  redirect(target);
}
