"use server";
import { cardChoice } from "@/lib/shopware/submission-store";
import { validateCard } from "@/lib/shopware/stripe";
import { paymentKind } from "@/lib/shopware/payment-methods";
import { releasePolicy } from "@/lib/release";
import { registerCustomer } from "@/lib/shopware/registration";
import { cookies } from "next/headers";
import { reviewCookie, reviewKey } from "@/lib/shopware/checkout-review";
import { getCart } from "@/lib/shopware/cart";
import { readSessionToken } from "@/lib/shopware/session";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canCheckout, getCheckoutCustomer } from "@/lib/shopware/account";
import { storeRequest } from "@/lib/shopware/client";
import { checkoutDetails } from "@/lib/shopware/checkout";
import { saveSessionToken, validContextToken } from "@/lib/shopware/session";
export async function startGuest(_: string, form: FormData) {
  if (!releasePolicy().writes)
    return "Im Testmodus ist die Gastbestellung deaktiviert.";
  if (await getCheckoutCustomer()) redirect("/kasse");
  const cart = await getCart();
  if (!cart?.lineItems.length || cart.price.taxStatus !== "gross")
    return "Bitte prüfen Sie Ihren Warenkorb und die Bruttopreise.";
  const result = await registerCustomer(form, undefined, true);
  if (result === "authenticated") redirect("/kasse");
  if (result === "confirm")
    return "Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link in Ihrem Postfach.";
  if (result === "submitted")
    return "Die Gastsitzung konnte nicht bestätigt werden. Bitte kontaktieren Sie uns.";
  return result;
}
export async function saveCheckout(_: string, form: FormData) {
  const customer = await getCheckoutCustomer();
  if (!customer || !canCheckout(customer))
    redirect("/konto/anmelden?weiter=kasse");
  const jar = await cookies();
  jar.delete(reviewCookie);
  const mode = form.get("mode");
  try {
    const details = await checkoutDetails();
    const id = (key: string) => String(form.get(key) || "");
    const address = (key: string) =>
      details.addresses.find((a) => a.id === id(key))?.id;
    const billingAddressId = address("billing"),
      shippingAddressId = address("shipping");
    let change: Record<string, string>;
    if (id("mode") === "address") {
      if (!releasePolicy().writes)
        return "Im Testmodus können keine Adressen gespeichert werden.";
      const required = z.string().trim().min(1).max(255);
      const data = z
        .object({
          firstName: required,
          lastName: required,
          street: required,
          zipcode: required,
          city: required,
          company: z.string().trim().max(255),
          countryId: required,
        })
        .parse(Object.fromEntries(form));
      if (!details.countries.some((c) => c.id === data.countryId))
        return "Bitte wählen Sie ein gültiges Land.";
      const saved = await storeRequest(
        "/account/address",
        z.object({ id: z.string() }),
        { body: { ...data, salutationId: "8d43c89f7bed473ca0e5a2f25860f1ba" } },
      );
      change =
        id("for") === "billing"
          ? { billingAddressId: saved.id }
          : { shippingAddressId: saved.id };
    } else if (mode === "addresses") {
      if (!billingAddressId || !shippingAddressId)
        return "Bitte wählen Sie beide Adressen.";
      change = { billingAddressId, shippingAddressId };
    } else {
      if (
        mode !== "methods" ||
        !details.methods[0].some((m) => m.id === id("payment")) ||
        !details.methods[1].some((m) => m.id === id("delivery"))
      )
        return "Bitte wählen Sie verfügbare Adressen, Versand- und Zahlungsarten.";
      change = {
        paymentMethodId: id("payment"),
        shippingMethodId: id("delivery"),
      };
    }
    const result = await storeRequest(
      "/context",
      z.object({ contextToken: z.string().refine(validContextToken) }),
      { method: "PATCH", body: change, readContextToken: true },
    );
    await saveSessionToken(result.contextToken);
    if (mode === "methods") {
      const refreshed = await checkoutDetails();
      if (
        refreshed.payment !== change.paymentMethodId ||
        refreshed.delivery !== change.shippingMethodId
      )
        return "Die Auswahl hat sich geändert. Bitte prüfen Sie Ihre Auswahl.";
      const key = reviewKey(
        await readSessionToken(),
        await getCart(),
        refreshed,
      );
      if (!key) return "Bitte prüfen Sie Ihren Warenkorb.";
      const payment = refreshed.methods[0].find(
        (m) => m.id === refreshed.payment,
      );
      if (payment && paymentKind(payment) === "card") {
        const pm = id("stripeMethod"),
          save = form.get("saveCard") === "on";
        const { last4 } = await validateCard(customer, pm, save);
        await cardChoice(result.contextToken, key, { pm, save, last4 });
      }
      jar.set(reviewCookie, key, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 1800,
      });
    }
  } catch {
    return "Die Auswahl konnte nicht übernommen werden. Bitte prüfen Sie Ihre Angaben und die gespeicherten Adressen.";
  }
  revalidatePath("/kasse");
  redirect(
    mode === "methods"
      ? "/kasse?schritt=pruefen"
      : mode === "addresses"
        ? "/kasse?schritt=zahlung"
        : "/kasse",
  );
}
