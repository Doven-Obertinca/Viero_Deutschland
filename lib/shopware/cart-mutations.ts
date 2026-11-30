import "server-only";
import { cartSchema } from "./cart";
import { ShopwareError, storeRequest } from "./client";
import { readSessionToken, saveSessionToken } from "./session";
import { getProductInContext } from "./products";
import { isShopwareId } from "./urls";
import { validQuantity, type QuantityLimits } from "./cart-quantity";

export type CartMutation = {
  mode: "add" | "update" | "remove";
  id: string;
  quantity?: number;
};
class CartInputError extends Error {}
export function cartMutationError(error: unknown) {
  if (error instanceof CartInputError) return error.message;
  if (error instanceof ShopwareError) {
    if (error.code === "TIMEOUT")
      return "Die Anfrage hat zu lange gedauert. Bitte prüfe den Warenkorb und versuche es erneut.";
    if (error.code === "CREDENTIALS")
      return "Deine Sitzung ist nicht mehr gültig. Bitte lade die Seite neu.";
    if (error.code === "REJECTED" || error.code === "NOT_FOUND")
      return "Der Artikel oder die gewünschte Menge ist nicht verfügbar. Bitte prüfe den Warenkorb.";
  }
  return "Der Warenkorb konnte nicht aktualisiert werden. Bitte versuche es erneut.";
}
export async function mutateCart(
  input: CartMutation,
  session = {
    read: readSessionToken,
    save: saveSessionToken,
  },
) {
  const { mode, id, quantity } = input;
  if (
    !["add", "update", "remove"].includes(mode) ||
    (mode === "add" ? !isShopwareId(id) : !/^[a-zA-Z0-9_-]{1,256}$/.test(id)) ||
    (mode !== "remove" && (!Number.isSafeInteger(quantity) || quantity! < 1))
  )
    throw new CartInputError(
      "Bitte wähle eine gültige Menge und einen gültigen Artikel.",
    );

  // Bootstrap a context before any writes; all subsequent requests use that token.
  let token = await session.read();
  if (!token && mode !== "add")
    throw new CartInputError(
      "Deine Sitzung ist abgelaufen. Bitte lade die Seite neu.",
    );
  const before = await storeRequest("/checkout/cart", cartSchema, {
    method: "GET",
    contextToken: token,
  });
  if (!token || before.token !== token) {
    // Shopware can renew an expired context. Persist its authoritative token
    // before validation and writes, instead of trapping this browser forever.
    await session.save(before.token);
    if (mode !== "add")
      throw new CartInputError(
        "Deine Sitzung wurde erneuert. Bitte prüfe den Warenkorb, bevor du den Artikel erneut änderst.",
      );
  }
  token = before.token;
  const existing = before.lineItems.find((item) => item.id === id);
  if (mode !== "add" && !existing)
    throw new CartInputError(
      "Dieser Artikel ist nicht mehr im Warenkorb. Bitte versuche es erneut.",
    );
  if (mode === "remove" && existing?.removable === false)
    throw new CartInputError("Dieser Artikel kann nicht entfernt werden.");
  if (mode === "update" && existing?.stackable === false)
    throw new CartInputError(
      "Die Menge dieses Artikels kann nicht geändert werden.",
    );
  let expected = quantity;
  if (mode !== "remove") {
    let limits: QuantityLimits | null | undefined =
      existing?.quantityInformation;
    if (mode === "add") {
      const product = await getProductInContext(id, token);
      if (product.available === false || product.childCount)
        throw new CartInputError(
          "Bitte wähle eine verfügbare Produktvariante.",
        );
      limits = {
        minPurchase: Number(product.minPurchase) || 1,
        purchaseSteps: Number(product.purchaseSteps) || 1,
        maxPurchase:
          typeof product.calculatedMaxPurchase === "number"
            ? product.calculatedMaxPurchase
            : typeof product.maxPurchase === "number"
              ? product.maxPurchase
              : undefined,
      };
      if (!validQuantity(quantity!, limits))
        throw new CartInputError(
          "Bitte beachte die Mindestmenge, Höchstmenge und Mengenschritte dieses Artikels.",
        );
      expected = (existing?.quantity ?? 0) + quantity!;
    }
    if (!validQuantity(expected!, limits))
      throw new CartInputError(
        "Die gewünschte Menge ist nicht verfügbar. Bitte beachte die Mengenschritte und Höchstmenge.",
      );
  }
  const cart = await storeRequest("/checkout/cart/line-item", cartSchema, {
    contextToken: token,
    method: mode === "add" ? "POST" : mode === "remove" ? "DELETE" : "PATCH",
    body:
      mode === "remove"
        ? { ids: [id] }
        : {
            items: [
              mode === "add"
                ? { id, referencedId: id, type: "product", quantity }
                : { id, quantity },
            ],
          },
  });
  if (cart.token !== token) await session.save(cart.token);
  const confirmed = cart.lineItems.find((item) => item.id === id);
  if (
    mode === "remove"
      ? !!confirmed
      : !confirmed || confirmed.quantity !== expected
  )
    throw new CartInputError(
      "Shopware hat die Menge wegen Verfügbarkeit oder Mengengrenzen angepasst. Bitte prüfe den aktualisierten Warenkorb.",
    );
  const errors = Object.values(cart.errors ?? {});
  if (
    errors.some(
      (error) =>
        typeof error === "object" &&
        error !== null &&
        "level" in error &&
        Number(error.level) >= 20,
    )
  )
    throw new CartInputError(
      "Bitte prüfe den Warenkorb: Mindestens ein Artikel ist nicht in der gewünschten Menge verfügbar.",
    );
  return cart;
}
