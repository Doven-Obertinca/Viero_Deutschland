import { businessGroupId, standardGroupId } from "./guest";
import { storefrontOrigin } from "./config";
import "server-only";
import { cache } from "react";
import { z } from "zod";
import { storeRequest, ShopwareError } from "./client";
import { readSessionToken, validContextToken } from "./session";
import { classifyCustomer } from "./customer-classification";
const customerSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  guest: z.boolean(),
  active: z.boolean().optional(),
  requestedGroupId: z.string().nullish(),
  groupId: z.string().optional(),
  accountType: z.string().optional(),
});
export type Customer = z.infer<typeof customerSchema>;
export { businessGroupId, standardGroupId as consumerGroupId };
export const pendingMessage =
  "Ihr Geschäftskundenantrag wird geprüft. Sie können bereits zu unseren regulären Konditionen bestellen.";
export function hasBusinessPrivileges(customer: Customer | null) {
  return (
    !!customer?.id &&
    customer.active !== false &&
    classifyCustomer(customer) === "approved-business"
  );
}
export function isPendingBusiness(customer: Customer | null) {
  return (
    !!customer?.id &&
    customer.active !== false &&
    classifyCustomer(customer) === "pending-business"
  );
}
export function isLegacyStandardPriceBusiness(customer: Customer | null) {
  return (
    !!customer?.id &&
    customer.active !== false &&
    classifyCustomer(customer) === "legacy-standard-price-business"
  );
}
export function canPurchase(customer: Customer | null) {
  if (!customer?.id || customer.active === false || !customer.groupId)
    return false;
  const classification = classifyCustomer(customer);
  return (
    classification === "approved-business" ||
    classification === "pending-business" ||
    classification === "legacy-standard-price-business" ||
    (classification === "private" && typeof customer.guest === "boolean")
  );
}
export const canCheckout = canPurchase;
export const getCheckoutCustomer = cache(async () => {
  const token = await readSessionToken();
  if (!token) return null;
  try {
    const customer = await storeRequest("/account/customer", customerSchema, {
      contextToken: token,
    });
    return customer;
  } catch (error) {
    if (
      error instanceof ShopwareError &&
      (error.code === "CREDENTIALS" || error.code === "NOT_FOUND")
    )
      return null;
    throw error;
  }
});
export const getCustomer = cache(async () => {
  const customer = await getCheckoutCustomer();
  return customer?.guest ? null : customer;
});
export async function loginCustomer(username: string, password: string) {
  const response = await storeRequest(
    "/account/login",
    z.object({ contextToken: z.string().refine(validContextToken) }),
    { body: { username, password }, readContextToken: true },
  );
  const customer = await storeRequest("/account/customer", customerSchema, {
    contextToken: response.contextToken,
  });
  if (customer.guest || customer.active === false)
    throw new ShopwareError("CREDENTIALS");
  return { token: response.contextToken, customer };
}
export async function logoutCustomer(token: string) {
  return storeRequest(
    "/account/logout",
    z.object({ contextToken: z.string().refine(validContextToken) }),
    { contextToken: token, readContextToken: true },
  );
}
// These existing public storefront routes preserve business registration,
// customer-group approval and Shopware's email confirmation/recovery flows.
export const shopwareAccountLinks = {
  get register() {
    return storefrontOrigin() + "/registrierung?nr";
  },
  get recover() {
    return storefrontOrigin() + "/account/recover";
  },
};
