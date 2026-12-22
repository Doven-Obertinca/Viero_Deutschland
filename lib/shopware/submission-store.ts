import "server-only";
import { createHash, randomUUID } from "node:crypto";

export class SubmissionStoreError extends Error {
  constructor() {
    super("Order submission could not be reconciled");
  }
}

// Pending attempts never expire: a crashed/ambiguous attempt requires
// reconciliation. Use a persistent Redis database with no eviction.
export async function durableSubmission(
  review: string,
  submit: () => Promise<string>,
  definitive: (error: unknown) => boolean,
) {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token) throw new SubmissionStoreError();
  const url = new URL(endpoint);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new SubmissionStoreError();
  async function command(args: (string | number)[]) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new SubmissionStoreError();
      const data = await response.json();
      if (data.error || !("result" in data)) throw new SubmissionStoreError();
      return data.result;
    } catch {
      throw new SubmissionStoreError();
    }
  }
  const key =
    "viero:submission:" +
    createHash("sha256")
      .update(`${process.env.SHOPWARE_STORE_API_URL}:${review}`)
      .digest("hex");
  const pending = JSON.stringify({
    status: "pending",
    attempt: randomUUID(),
    at: new Date().toISOString(),
  });
  const reserved = await command(["SET", key, pending, "NX"]);
  if (reserved !== "OK") {
    if (reserved !== null) throw new SubmissionStoreError();
    const stored = await command(["GET", key]);
    if (typeof stored !== "string") throw new SubmissionStoreError();
    let record;
    try {
      record = JSON.parse(stored);
    } catch {
      throw new SubmissionStoreError();
    }
    if (record.status === "confirmed" && typeof record.result === "string")
      return record.result;
    throw new SubmissionStoreError();
  }
  let result: string;
  try {
    result = await submit();
  } catch (error) {
    if (definitive(error)) {
      // Only the owner may release a reservation after a definite rejection.
      await command([
        "EVAL",
        "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",
        1,
        key,
        pending,
      ]);
    }
    throw error;
  }
  const saved = await command([
    "EVAL",
    "if redis.call('GET',KEYS[1]) == ARGV[1] then redis.call('SET',KEYS[1],ARGV[2]); if ARGV[3] == 'payment' then redis.call('EXPIRE',KEYS[1],1800) end; return 1 else return 0 end",
    1,
    key,
    pending,
    JSON.stringify({ status: "confirmed", result }),
    review.startsWith("payment:") ? "payment" : "order",
  ]);
  if (saved !== 1) throw new SubmissionStoreError();
  return result;
}
