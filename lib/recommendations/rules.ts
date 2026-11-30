import { z } from "zod";
import type { Product } from "../shopware/types";

// Explicit, reviewed metadata only. A cross-selling group name is not proof of compatibility.
const ruleSchema = z
  .object({
    productId: z.string().regex(/^[a-f0-9]{32}$/i),
    kind: z.enum(["required", "accessory", "enhancement"]),
    verified: z.literal(true),
    sourceUrl: z.url().refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        [
          "vierodecoratives.com",
          "www.vierodecoratives.com",
          "docuproxy.cromology.it",
        ].includes(url.hostname)
      );
    }),
    reason: z.string().trim().min(10).max(240),
    applications: z
      .array(z.string().trim().min(1).max(100))
      .max(12)
      .default([]),
    // Required components must state the application/substrate conditions.
    conditions: z.string().trim().min(10).max(300).optional(),
  })
  .refine(
    (rule) =>
      rule.kind !== "required" ||
      (!!rule.conditions && rule.applications.length > 0),
  );
export function documentedRules(product: Product) {
  const raw = product.customFields?.viero_recommendations;
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).flatMap((value) => {
    const parsed = ruleSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}
