import "server-only";
import { paymentKind } from "./payment-methods";
import { accountOrderSchema } from "./account-orders";
import { storeRequest } from "./client";
import { matchesOrderChannel } from "./order-channel";
import { z } from "zod";
import { isShopwareId } from "./urls";
import {
  canCheckout,
  getCheckoutCustomer,
  type Customer,
} from "./account";
export async function confirmedOrder(id: string, customer: Customer) {
  if (!isShopwareId(id) || !canCheckout(customer)) return;
  const activeCustomer = await getCheckoutCustomer();
  if (
    !activeCustomer ||
    activeCustomer.id !== customer.id ||
    !canCheckout(activeCustomer)
  )
    return;
  const result = await storeRequest(
    "/order",
    z.object({
      orders: z.object({
        elements: z.array(
          accountOrderSchema.extend({
            id: z.string(),
            orderCustomer: z
              .object({ customerId: z.string().nullable().optional() })
              .nullish(),
            amountTotal: z.number(),
            currency: z.object({ isoCode: z.string() }),
            orderNumber: z.string().trim().min(1),
            transactions: z
              .array(
                z.object({
                  amount: z.object({ totalPrice: z.number() }).nullish(),
                  paymentMethod: z
                    .object({
                      id: z.string().optional(),
                      name: z.string(),
                      technicalName: z.string().nullish(),
                    })
                    .nullish(),
                  stateMachineState: z
                    .object({ technicalName: z.string() })
                    .nullish(),
                }),
              )
              .nullish(),
          }),
        ),
      }),
    }),
    {
      body: {
        ids: [id],
        associations: {
          orderCustomer: {},
          stateMachineState: {},
          lineItems: {},
          billingAddress: { associations: { country: {} } },
          deliveries: {
            associations: {
              stateMachineState: {},
              shippingMethod: {},
              shippingOrderAddress: { associations: { country: {} } },
            },
          },
          currency: {},
          transactions: {
            sort: [{ field: "createdAt", order: "DESC" }],
            associations: { stateMachineState: {}, paymentMethod: {} },
          },
        },
      },
    },
  );
  const order = result.orders.elements.find((o) => o.id === id);
  if (!order || !matchesOrderChannel(order)) return;
  const orderCustomerId = order.orderCustomer?.customerId;
  // Shopware scopes /order to the active customer but can omit customerId.
  if (orderCustomerId != null && orderCustomerId !== activeCustomer.id) return;
  return order;
}

// Both VIERO Shopware confirmation templates use this exact reference.
export function prepaymentReference(
  order: NonNullable<Awaited<ReturnType<typeof confirmedOrder>>>,
) {
  const tx = order.transactions?.[0];
  const direct =
    !!tx?.paymentMethod && paymentKind(tx.paymentMethod) === "transfer";
  if (
    !order.stateMachineState ||
    order.stateMachineState.technicalName === "cancelled" ||
    (!direct && tx?.paymentMethod?.technicalName !== "payment_prepayment") ||
    tx?.stateMachineState?.technicalName !== "open" ||
    order.currency.isoCode !== "EUR" ||
    order.amountTotal <= 0 ||
    tx.amount?.totalPrice !== order.amountTotal
  )
    return null;
  return direct ? order.orderNumber : `VIERO ${order.orderNumber}`;
}
