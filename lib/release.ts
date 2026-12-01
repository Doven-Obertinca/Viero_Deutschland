// Server-side release policy. A date passing never activates the shop by itself.
export const earliestLaunch = Date.parse("2026-12-31T23:00:00.000Z");
export const vieroChannelId = "01907421f12572c39efe08062d1036d5";
const productionChannels = [
  vieroChannelId,
  "c9720f90db6b404cac8237a2f3929bb3", // Oberflaechenwelt
  "98432def39fc4624b33213a56b8c944d", // Existing production Headless channel
];
type Environment = Record<string, string | undefined>;
export function releasePolicy(
  env: Environment = process.env,
  now = Date.now(),
) {
  const live =
    env.VIERO_RELEASE_MODE === "live" &&
    env.VIERO_LAUNCH_APPROVED === "true" &&
    now >= earliestLaunch;
  const staging =
    env.VIERO_RELEASE_MODE === "staging" &&
    env.SHOPWARE_ENVIRONMENT === "staging" &&
    env.VIERO_STAGING_WRITES === "true" &&
    /^[a-f0-9]{32}$/i.test(env.SHOPWARE_EXPECTED_CHANNEL_ID ?? "") &&
    !productionChannels.includes(env.SHOPWARE_EXPECTED_CHANNEL_ID ?? "");
  return {
    live,
    writes: live || staging,
    preview: !live,
    expectedChannel: staging
      ? env.SHOPWARE_EXPECTED_CHANNEL_ID!
      : vieroChannelId,
  };
}

// Store API uses POST for reads too. Allow only known reads and disposable
// browser cart/session operations while reviewing the real catalog.
export function previewRequestAllowed(path: string, method: string) {
  const route = path.split("?")[0].replace(/\/+$/, "");
  if (["GET", "HEAD"].includes(method)) return true;
  if (/^\/checkout\/cart(?:\/line-item)?$/.test(route)) return true;
  if (route === "/context" && method === "PATCH") return true;
  if (method !== "POST") return false;
  return /^(?:\/(?:context|product|category|seo-url|language|country|country-state|salutation|payment-method|shipping-method|order)|\/product(?:-listing)?\/[a-z0-9_-]+(?:\/cross-selling)?|\/category\/[a-z0-9_-]+|\/navigation\/[a-z0-9_-]+\/[a-z0-9_-]+|\/account\/(?:login|logout|customer|list-address))$/i.test(
    route,
  );
}
