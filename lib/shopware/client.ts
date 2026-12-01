import "server-only";
import { z } from "zod";
import { shopwareConfig } from "./config";
import { readSessionToken } from "./session";
import { previewRequestAllowed, releasePolicy } from "../release";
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
  ) {
    super(code);
  }
}
export async function storeRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: {
    body?: unknown;
    readContextToken?: boolean;
    contextToken?: string;
    method?: "GET" | "POST" | "PATCH" | "DELETE";
  } = {},
): Promise<T> {
  let config;
  const release = releasePolicy();
  const method = options.method ?? "POST";
  if (!release.writes && !previewRequestAllowed(path, method))
    throw new ShopwareError("CONFIGURATION");
  try {
    config = shopwareConfig();
  } catch {
    throw new ShopwareError("CONFIGURATION");
  }
  const contextToken = options.contextToken ?? (await readSessionToken());
  // Verify the actual key's channel before any persistent mutation. A hostname
  // or an environment label alone is not proof of channel identity.
  if (!previewRequestAllowed(path, method)) {
    let channel: unknown;
    try {
      const context = await fetch(`${config.url}/context`, {
        headers: {
          "sw-access-key": config.key,
          ...(contextToken ? { "sw-context-token": contextToken } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!context.ok) throw new Error("Unavailable context");
      channel = (await context.json()).salesChannel?.id;
    } catch {
      throw new ShopwareError("CONFIGURATION");
    }
    if (channel !== release.expectedChannel)
      throw new ShopwareError("CONFIGURATION");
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
    return schema.parse(await response.json());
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
