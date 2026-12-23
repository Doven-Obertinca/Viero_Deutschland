import { paymentKind } from "./payment-methods";
import "server-only";
import { ShopwareError, storeRequest } from "./client";
import { isShopwareId } from "./urls";
import { canCheckout, type Customer } from "./account";
import { releasePolicy } from "../release";
import { submitOrderOnce } from "@/lib/shopware/order-submit";
import { eligibleTransaction } from "@/lib/shopware/payment";
import { z } from "zod";
import { siteUrl } from "@/lib/seo";

export async function createReviewedOrder(
  key: string,
  expectedPaymentId: string,
) {
  if (!releasePolicy().writes || !/^[a-f0-9]{64}$/.test(key))
    throw new ShopwareError("CONFIGURATION");
  return submitOrderOnce(key, async () => {
    const placed = await storeRequest(
      "/checkout/order",
      z.object({ id: z.string().refine(isShopwareId) }),
      { expectedPaymentId },
    );
    return placed.id;
  });
}
export async function initiatePayment(id: string, customer: Customer) {
  if (!releasePolicy().writes || !isShopwareId(id) || !canCheckout(customer))
    throw new ShopwareError("CONFIGURATION");
  const finish = new URL("/kasse/bestellung", siteUrl());
  finish.searchParams.set("id", id);

  const tx = await eligibleTransaction(id, customer);
  if (!tx) throw new Error("Zahlung nicht verfügbar");
  if (paymentKind(tx.paymentMethod) === "card")
    return finish.pathname + "?id=" + id;
  return submitOrderOnce(
    `payment:${id}:${tx.id}:${tx.stateMachineState.technicalName}`,
    async () => {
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
      // All three offline handlers must stay on the reviewed confirmation.
      if (
        provider &&
        provider !== finish.href &&
        provider !== finish.href + "&fehler=1"
      )
        throw new ShopwareError("RESPONSE");
      return provider || finish.pathname + "?id=" + id + "&fertig=1";
    },
  );
}
