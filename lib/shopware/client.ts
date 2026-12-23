import "server-only";
import { z } from "zod";
import {
  registrationChannel,
  realPreviewRegistration,
} from "./registration-policy";
import { businessGroupId, guestGroupId, standardGroupId } from "./guest";
import { shopwareConfig } from "./config";
import { readSessionToken } from "./session";
import { previewRequestAllowed, releasePolicy } from "../release";
import { classifyCustomer } from "./customer-classification";
export class ShopwareError extends Error {
  constructor(
    public code:
      | "CONFIGURATION"
      | "UNAVAILABLE"
      | "TIMEOUT"
      | "CREDENTIALS"
      | "NOT_FOUND"
      | "RESPONSE"
      | "REJECTED"
      | "THROTTLED",
    public status?: number,
    public registrationIssue?:
      "duplicate" | "password" | "address" | "email" | "testEmail",
  ) {
    super(code);
  }
}
export async function storeRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: {
    body?: unknown;
    expectedPaymentId?: string;
    readContextToken?: boolean;
    onContextToken?: (token: string) => void;
    contextToken?: string;
    method?: "GET" | "POST" | "PATCH" | "DELETE";
  } = {},
): Promise<T> {
  let config;
  const release = releasePolicy();
  const method = options.method ?? "POST";
  const registration = path === "/account/register" && method === "POST";
  const expected = registration
    ? registrationChannel()
    : release.writes
      ? release.expectedChannel
      : null;
  const mutation = !previewRequestAllowed(path, method);
  if (!expected && mutation) throw new ShopwareError("CONFIGURATION");
  const registrationData =
    registration && options.body && typeof options.body === "object"
      ? (options.body as Record<string, unknown>)
      : null;
  const guest = registrationData?.guest === true;
  if (
    guest &&
    (!release.writes ||
      !guestGroupId() ||
      registrationData.accountType !== "private" ||
      "requestedGroupId" in registrationData ||
      "groupId" in registrationData)
  )
    throw new ShopwareError("CONFIGURATION");
  if (registration && realPreviewRegistration()) {
    const body = options.body;
    if (
      !body ||
      typeof body !== "object" ||
      !("email" in body) ||
      typeof body.email !== "string" ||
      body.email.toLowerCase() !==
        process.env.VIERO_PREVIEW_REGISTRATION_EMAIL?.toLowerCase()
    )
      throw new ShopwareError("REJECTED", 403, "testEmail");
  }
  try {
    config = shopwareConfig();
  } catch {
    throw new ShopwareError("CONFIGURATION");
  }
  const contextToken = options.contextToken ?? (await readSessionToken());
  // Verify the actual key's channel before any persistent mutation. A hostname
  // or an environment label alone is not proof of channel identity.
  if (mutation) {
    let channel: unknown;
    try {
      const context = await fetch(`${config.url}/context`, {
        headers: {
          "sw-access-key": config.key,
          ...(contextToken ? { "sw-context-token": contextToken } : {}),
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!context.ok) throw new Error("Unavailable context");
      const data = await context.json();
      channel = data.salesChannel?.id;
      if (path === "/checkout/order" || path === "/handle-payment") {
        const customer = data.customer;
        const group = data.currentCustomerGroup;
        const tax = data.taxState ?? data.context?.taxState;
        const profile = classifyCustomer(customer);
        const business = profile === "approved-business";
        const expectedGroup = business ? businessGroupId : standardGroupId();
        if (
          (options.expectedPaymentId !== undefined &&
            data.paymentMethod?.id !== options.expectedPaymentId) ||
          profile === "ineligible" ||
          typeof customer?.guest !== "boolean" ||
          !expectedGroup ||
          customer.groupId !== expectedGroup ||
          group?.id !== expectedGroup ||
          data.currency?.isoCode !== "EUR" ||
          (data.context?.taxState != null && data.context.taxState !== tax) ||
          typeof group.displayGross !== "boolean" ||
          (!business && !group.displayGross) ||
          (tax !== (group.displayGross ? "gross" : "net") &&
            !(business && tax === "tax-free"))
        )
          throw new Error("Unverified customer pricing context");
      }
      if (registrationData?.accountType === "private") {
        const group = data.currentCustomerGroup;
        if (
          realPreviewRegistration() ||
          data.customer ||
          !group?.id ||
          group.id !== standardGroupId() ||
          data.salesChannel?.customerGroupId !== group.id ||
          group.name !== "Shopkunden" ||
          group.displayGross !== true ||
          (data.taxState ?? data.context?.taxState) !== "gross"
        )
          throw new Error("Consumer group unavailable");
      }
    } catch {
      throw new ShopwareError("CONFIGURATION");
    }
    if (channel !== expected) throw new ShopwareError("CONFIGURATION");
  }
  let response: Response;
  try {
    response = await fetch(`${config.url}${path}`, {
      method: options.method ?? "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "sw-access-key": config.key,
        "sw-include-seo-urls": "true",
        "sw-inheritance": "true",
        ...(contextToken ? { "sw-context-token": contextToken } : {}),
      },
      body:
        options.method === "GET"
          ? undefined
          : JSON.stringify(options.body ?? {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    throw new ShopwareError(
      error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError")
        ? "TIMEOUT"
        : "UNAVAILABLE",
    );
  }
  if (
    !response.ok &&
    registration &&
    [400, 409, 422].includes(response.status)
  ) {
    const data = await response.json().catch(() => null);
    // Never return Shopware details, rejected values or email addresses.
    const errors = Array.isArray(data?.errors) ? data.errors : [];
    for (const error of errors) {
      const field = error?.source?.pointer;
      const issue = [
        "VIOLATION::CUSTOMER_EMAIL_NOT_UNIQUE",
        "79d30fe0-febf-421e-ac9b-1bfd5c9007f7",
        "CHECKOUT__CUSTOMER_EMAIL_ALREADY_EXISTS",
      ].includes(error?.code)
        ? "duplicate"
        : field === "/password"
          ? "password"
          : field === "/email"
            ? "email"
            : /^\/(billingAddress|shippingAddress)(\/|$)/.test(field)
              ? "address"
              : undefined;
      if (issue) throw new ShopwareError("REJECTED", response.status, issue);
    }
    throw new ShopwareError("REJECTED", response.status);
  }
  if (!response.ok)
    throw new ShopwareError(
      response.status === 429
        ? "THROTTLED"
        : response.status === 400 || response.status === 422
          ? "REJECTED"
          : response.status === 401 || response.status === 403
            ? "CREDENTIALS"
            : response.status === 404
              ? "NOT_FOUND"
              : "UNAVAILABLE",
      response.status,
    );
  try {
    if (options.readContextToken) {
      const token = response.headers.get("sw-context-token");
      if (token) return schema.parse({ contextToken: token });
    }
    const result = schema.parse(await response.json());
    const token = response.headers.get("sw-context-token");
    if (token) options.onContextToken?.(token);
    return result;
  } catch {
    throw new ShopwareError("RESPONSE");
  }
}
export function publicError(error: unknown) {
  const code = error instanceof ShopwareError ? error.code : "UNAVAILABLE";
  return {
    code,
    message:
      code === "CONFIGURATION"
        ? "Der Produktkatalog wird eingerichtet. Bitte versuchen Sie es später erneut."
        : "Der Produktkatalog ist vorübergehend nicht erreichbar. Bitte versuchen Sie es später erneut.",
  };
}
