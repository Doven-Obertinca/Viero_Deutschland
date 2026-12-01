import { createHash, timingSafeEqual } from "node:crypto";

export function previewAuthorized(header: string | null, env = process.env) {
  if (!env.VIERO_PREVIEW_USER || !env.VIERO_PREVIEW_PASSWORD) return false;
  const expected = `Basic ${Buffer.from(`${env.VIERO_PREVIEW_USER}:${env.VIERO_PREVIEW_PASSWORD}`).toString("base64")}`;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(header ?? ""), hash(expected));
}
