import { matchesOrderChannel } from "./order-channel";
import { z } from "zod";
import { storeRequest } from "./client";
import { invoiceEligible } from "./invoice";
import { paymentKind } from "./payment-methods";
import { canCheckout, getCheckoutCustomer, type Customer } from "./account";
export const transactionSchema = z.object({
  id: z.string(),
  amount: z.object({ totalPrice: z.number() }),
  paymentMethod: z.object({
    id: z.string().optional(),
    technicalName: z.string().nullish(),
  }),
  stateMachineState: z.object({ technicalName: z.string() }),
});
export async function paymentAllowed(id: string, customer: Customer) {
  return !!(await eligibleTransaction(id, customer));
}
export async function eligibleTransaction(id: string, customer: Customer) {
  if (!canCheckout(customer)) return false;
  const activeCustomer = await getCheckoutCustomer();
  if (
    !activeCustomer ||
    activeCustomer.id !== customer.id ||
    !canCheckout(activeCustomer)
  )
    return false;
  const result = await storeRequest(
    "/order",
    z.object({
      orders: z.object({
        elements: z.array(
          z.object({
            id: z.string(),
            amountTotal: z.number().positive(),
            currency: z.object({ isoCode: z.string() }).optional(),
            salesChannelId: z.string().optional(),
            orderCustomer: z
              .object({ customerId: z.string().nullable().optional() })
              .nullish(),
            stateMachineState: z.object({ technicalName: z.string() }),
            transactions: z.array(transactionSchema),
          }),
        ),
      }),
    }),
    {
      body: {
        ids: [id],
        associations: {
          orderCustomer: {},
          currency: {},
          stateMachineState: {},
          transactions: {
            sort: [{ field: "createdAt", order: "DESC" }],
            associations: { paymentMethod: {}, stateMachineState: {} },
          },
        },
      },
    },
  );
  const order = result.orders.elements.find((o) => o.id === id);
  const orderCustomerId = order?.orderCustomer?.customerId;
  if (orderCustomerId != null && orderCustomerId !== activeCustomer.id)
    return false;
  const tx = order?.transactions[0];
  if (
    !order ||
    !matchesOrderChannel(order) ||
    !tx ||
    order.stateMachineState.technicalName === "cancelled" ||
    tx.amount.totalPrice !== order.amountTotal ||
    !["open", "failed", "cancelled"].includes(
      tx.stateMachineState.technicalName,
    )
  )
    return false;
  const kind = paymentKind(tx.paymentMethod);
  if (
    kind === "card" &&
    (order.currency?.isoCode !== "EUR" ||
      order.transactions.length !== 1 ||
      !["open", "in_progress"].includes(order.stateMachineState.technicalName))
  )
    return false;
  if (!kind || (kind === "invoice" && !(await invoiceEligible(customer, id))))
    return false;
  return tx;
}

// An open offline payment is awaiting a bank transfer/invoice settlement,
// not a reason to initiate handle-payment again when viewing an order.
export function paymentNeedsRetry(
  technicalName: string | null | undefined,
  state: string | undefined,
) {
  if (
    [
      "paid",
      "in_progress",
      "refunded",
      "refunded_partially",
      "chargeback",
    ].includes(state ?? "")
  )
    return false;
  if (
    [
      "payment_prepayment",
      "payment_invoicepayment",
      "direktueberweisung",
    ].includes(technicalName ?? "")
  )
    return state === "failed" || state === "cancelled";
  return state === "open" || state === "failed" || state === "cancelled";
}
