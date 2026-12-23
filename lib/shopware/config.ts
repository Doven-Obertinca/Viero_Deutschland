import "server-only";
export function storefrontOrigin() {
  const url = new URL(
    process.env.SHOPWARE_STORE_API_URL ||
      "https://viero-deutschland.de/store-api",
  );
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("CONFIGURATION");
  return url.origin;
}
export function registrationStorefrontOrigin() {
  const staging = process.env.SHOPWARE_ENVIRONMENT === "staging";
  const value = staging
    ? process.env.SHOPWARE_STOREFRONT_URL
    : process.env.SITE_URL;
  if (!value) throw new Error("CONFIGURATION");
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (staging ? url.origin !== "http://localhost" : url.protocol !== "https:")
  )
    throw new Error("CONFIGURATION");
  return url.origin;
}
export function shopwareConfig() {
  const url = process.env.SHOPWARE_STORE_API_URL;
  const key = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  if (!url || !key) throw new Error("CONFIGURATION");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost")
    throw new Error("CONFIGURATION");
  return { url: url.replace(/\/$/, ""), key };
}
