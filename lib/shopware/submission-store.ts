import "server-only";
import { createHash, randomUUID } from "node:crypto";

export class SubmissionStoreError extends Error {
  constructor() {
    super("Order submission could not be reconciled");
  }
}

async function command(args: (string | number)[]) {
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
function submissionKey(review: string) {
  return (
    "viero:submission:" +
    createHash("sha256")
      .update(`${process.env.SHOPWARE_STORE_API_URL}:${review}`)
      .digest("hex")
  );
}
export async function confirmedSubmission(
  review: string,
): Promise<string | undefined> {
  const stored = await command(["GET", submissionKey(review)]);
  if (stored === null) return;
  if (typeof stored !== "string") throw new SubmissionStoreError();
  const record = JSON.parse(stored);
  if (record.status !== "confirmed" || typeof record.result !== "string")
    throw new SubmissionStoreError();
  return record.result;
}
// Pending attempts never expire: a crashed/ambiguous attempt requires
// reconciliation. Use a persistent Redis database with no eviction.
export async function durableSubmission(
  review: string,
  submit: () => Promise<string>,
  definitive: (error: unknown) => boolean,
) {
  const key = submissionKey(review);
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

// Short-lived opaque Stripe references only. Never persist card fields or client secrets.
export async function cardChoice(
  session: string,
  scope: string,
  choice?: { pm: string; save: boolean; last4: string },
) {
  const key = submissionKey("card-choice:" + session + ":" + scope);
  if (choice) {
    if (
      (await command(["SET", key, JSON.stringify(choice), "EX", 1800])) !== "OK"
    )
      throw new SubmissionStoreError();
    return choice;
  }
  const stored = await command(["GET", key]);
  if (typeof stored !== "string") return;
  return JSON.parse(stored) as { pm: string; save: boolean; last4: string };
}
