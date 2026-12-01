import "server-only";
import { ShopwareError } from "./client";
import { durableSubmission } from "./submission-store";

function definitive(error: unknown) {
  return (
    error instanceof ShopwareError &&
    [
      "REJECTED",
      "CREDENTIALS",
      "NOT_FOUND",
      "THROTTLED",
      "CONFIGURATION",
    ].includes(error.code)
  );
}

// The review hash contains the session, cart and selected checkout details.
// Coalesce concurrent submissions in this worker. Never automatically repeat
// an order POST after an ambiguous timeout or malformed success response.
const submissions = new Map<
  string,
  { expires: number; result: Promise<string> }
>();
const retention = 30 * 60 * 1000;
export function submitOrderOnce(
  review: string,
  submit: () => Promise<string>,
): Promise<string> {
  const now = Date.now();
  for (const [key, entry] of submissions)
    if (entry.expires < now) submissions.delete(key);
  const existing = submissions.get(review);
  if (existing) return existing.result;
  if (submissions.size >= 1000)
    return Promise.reject(new ShopwareError("THROTTLED"));
  const result = Promise.resolve()
    .then(() =>
      process.env.NODE_ENV === "production" ||
      process.env.UPSTASH_REDIS_REST_URL
        ? durableSubmission(review, submit, definitive)
        : submit(),
    )
    .catch((error) => {
      // A definitive rejection did not create an order; a fresh review may retry.
      if (definitive(error)) submissions.delete(review);
      throw error;
    });
  submissions.set(review, { expires: now + retention, result });
  return result;
}
