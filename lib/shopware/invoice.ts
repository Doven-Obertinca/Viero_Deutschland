import { cache } from "react";
import { matchesOrderChannel } from "./order-channel";
import { z } from "zod";
import { canCheckout, hasBusinessPrivileges, type Customer } from "./account";
import { storeRequest } from "./client";
const state = z.object({ technicalName: z.string() });
const history = z.object({
  orders: z.object({
    elements: z.array(
      z.object({
        id: z.string(),
        salesChannelId: z.string().optional(),
        createdAt: z.string().optional(),
        orderCustomer: z.object({ customerId: z.string().nullable() }),
        stateMachineState: state,
      }),
    ),
  }),
});
export const invoiceEligible = cache(async function invoiceEligible(
  customer: Customer | null,
  excludeId?: string,
) {
  if (
    !customer ||
    !canCheckout(customer) ||
    customer.guest ||
    customer.requestedGroupId ||
    (customer.accountType === "business" && !hasBusinessPrivileges(customer))
  )
    return false;
  // For a payment retry, a later purchase cannot qualify the first order.
  let cutoff = excludeId ? undefined : Infinity;
  const seen = new Set<string>();
  for (let page = 1; page <= 20; page++) {
    const { orders } = await storeRequest("/order", history, {
      body: {
        page,
        limit: 50,
        sort: [
          { field: "createdAt", order: "DESC" },
          { field: "id", order: "ASC" },
        ],
        associations: {
          orderCustomer: {},
          stateMachineState: {},
        },
      },
    });
    if (!orders.elements.every(matchesOrderChannel)) return false;
    const fresh = orders.elements.filter((order) => !seen.has(order.id));
    if (!fresh.length) return false;
    fresh.forEach((order) => seen.add(order.id));
    if (excludeId && cutoff === undefined) {
      const current = fresh.find(
        (o) => o.id === excludeId && o.orderCustomer.customerId === customer.id,
      );
      if (current) {
        cutoff = Date.parse(current.createdAt ?? "");
        if (!Number.isFinite(cutoff)) return false;
      }
    }
    const before = cutoff;
    if (
      before !== undefined &&
      fresh.some(
        (o) =>
          o.id !== excludeId &&
          (!excludeId || Date.parse(o.createdAt ?? "") < before) &&
          o.orderCustomer.customerId === customer.id &&
          ["open", "in_progress", "completed"].includes(
            o.stateMachineState.technicalName,
          ),
      )
    )
      return true;
    if (orders.elements.length < 50) return false;
  }
  return false;
});
