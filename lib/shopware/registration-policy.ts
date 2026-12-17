import "server-only";
import { releasePolicy, vieroChannelId } from "../release";

// Preview can test registration only against a separately provisioned sandbox.
// This does not grant cart checkout, payment or any other persistent writes.
export function registrationChannel() {
  const policy = releasePolicy();
  if (policy.writes) return policy.expectedChannel;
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
