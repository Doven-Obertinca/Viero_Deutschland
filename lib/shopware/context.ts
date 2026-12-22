import { z } from "zod";
import { cache } from "react";
import { storeRequest, ShopwareError } from "./client";
import { standardGroupId } from "./guest";
import { contextSchema } from "./types";
export const getContext = cache(async () => {
  const ctx = await storeRequest("/context", contextSchema, { method: "GET" });
  const customer = z
    .object({
      accountType: z.string().optional(),
      groupId: z.string().optional(),
      requestedGroupId: z.string().nullish(),
    })
    .safeParse(ctx.customer);
  if (
    customer.success &&
    (customer.data.accountType === "private" ||
      customer.data.requestedGroupId ||
      customer.data.groupId === standardGroupId()) &&
    ctx.taxState !== "gross"
  )
    throw new ShopwareError("CONFIGURATION");
  return ctx;
});

export const languageSchema = z.object({
  id: z.string(),
  name: z.string(),
  locale: z.object({ code: z.string() }).nullish(),
});
export const getLanguages = cache(() =>
  storeRequest("/language", z.object({ elements: z.array(languageSchema) }), {
    body: { associations: { locale: {} } },
  }),
);
