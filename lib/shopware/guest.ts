import "server-only";
import { releasePolicy } from "../release";

export const businessGroupId = "01910c9a7541773c8463c17cc8893e9c";
// Verified gross Shopkunden default shared by all standard checkout paths.
export function standardGroupId() {
  if (process.env.SHOPWARE_ENVIRONMENT !== "staging")
    return "23b0a9d6180241ac8bfb1320e8a65381";
  const id = process.env.SHOPWARE_STAGING_GUEST_GROUP_ID;
  return id && /^[a-f0-9]{32}$/.test(id) && id !== businessGroupId ? id : null;
}
export function guestGroupId() {
  return releasePolicy().writes ? standardGroupId() : null;
}
