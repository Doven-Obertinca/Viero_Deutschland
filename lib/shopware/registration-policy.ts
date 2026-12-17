import "server-only";
import { z } from "zod";
import { releasePolicy, vieroChannelId } from "../release";

// A separate, explicit opt-in for one real Viero customer. Never grants
// releasePolicy().writes. The Store API client also verifies /context.
export function realPreviewRegistration() {
  const env = process.env;
  return (
    env.VIERO_PREVIEW_REAL_REGISTRATION === "true" &&
    env.VIERO_RELEASE_MODE === "preview" &&
    env.VIERO_LAUNCH_APPROVED === "false" &&
    env.VIERO_STAGING_WRITES === "false" &&
    env.VIERO_REGISTRATION_SANDBOX !== "true" &&
    env.SITE_URL === "https://viero-frontend.pinkaffe.de" &&
    env.SHOPWARE_ENVIRONMENT === "production" &&
    env.SHOPWARE_EXPECTED_CHANNEL_ID === vieroChannelId &&
    env.SHOPWARE_STORE_API_URL ===
      "https://shopware.viero-deutschland.de/store-api" &&
    z.email().max(254).safeParse(env.VIERO_PREVIEW_REGISTRATION_EMAIL).success
  );
}

export function registrationChannel() {
  const policy = releasePolicy();
  if (policy.writes) return policy.expectedChannel;
  if (realPreviewRegistration()) return vieroChannelId;
  const env = process.env;
  const id = env.SHOPWARE_EXPECTED_CHANNEL_ID;
  const api = URL.parse(env.SHOPWARE_STORE_API_URL ?? "");
  if (
    env.VIERO_RELEASE_MODE !== "preview" ||
    env.VIERO_LAUNCH_APPROVED !== "false" ||
    env.VIERO_REGISTRATION_SANDBOX !== "true" ||
    env.SHOPWARE_ENVIRONMENT !== "staging" ||
    env.VIERO_STAGING_WRITES === "true" ||
    !id ||
    !/^[a-f0-9]{32}$/.test(id) ||
    [
      vieroChannelId,
      "c9720f90db6b404cac8237a2f3929bb3",
      "98432def39fc4624b33213a56b8c944d",
    ].includes(id) ||
    !api ||
    api.protocol !== "https:" ||
    api.username ||
    api.password ||
    api.pathname.replace(/\/$/, "") !== "/store-api" ||
    api.search ||
    api.hash ||
    [
      "viero-deutschland.de",
      "www.viero-deutschland.de",
      "shopware.viero-deutschland.de",
    ].includes(api.hostname.replace(/\.$/, ""))
  )
    return null;
  return id;
}
