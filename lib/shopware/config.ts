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
export function shopwareConfig() {
  const url = process.env.SHOPWARE_STORE_API_URL;
  const key = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  if (!url || !key) throw new Error("CONFIGURATION");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost")
    throw new Error("CONFIGURATION");
  return { url: url.replace(/\/$/, ""), key };
}
