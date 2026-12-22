import { cache } from "react";
import { z } from "zod";
import { hasBusinessPrivileges, type Customer } from "./account";
import { storeRequest } from "./client";
const state = z.object({ technicalName: z.string() });
const history = z.object({
  orders: z.object({
    elements: z.array(
      z.object({
        id: z.string(),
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
    customer.guest ||
    customer.requestedGroupId ||
    (customer.accountType === "business" && !hasBusinessPrivileges(customer))
  )
    return false;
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
    const fresh = orders.elements.filter((order) => !seen.has(order.id));
    if (!fresh.length) return false;
    fresh.forEach((order) => seen.add(order.id));
    if (
      fresh.some(
        (o) =>
          o.id !== excludeId &&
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
