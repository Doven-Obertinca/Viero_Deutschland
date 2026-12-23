"use server";
import { getCheckoutCustomer } from "@/lib/shopware/account";
import { readSessionToken } from "@/lib/shopware/session";
import { cardChoice } from "@/lib/shopware/submission-store";
import { cardIntent, stripeEnabled } from "@/lib/shopware/stripe";
import { isShopwareId } from "@/lib/shopware/urls";

export async function prepareCard(
  id: string,
  amount: number,
  replacement?: string,
  save = false,
) {
  try {
    if (!stripeEnabled() || !isShopwareId(id)) return null;
    const customer = await getCheckoutCustomer(),
      token = await readSessionToken();
    if (!customer || !token) return null;
    const choice = replacement
      ? { pm: replacement, save }
      : await cardChoice(token, id);
    if (!choice || typeof choice.save !== "boolean") return null;
    const secret = await cardIntent(
      id,
      customer,
      choice.pm,
      choice.save,
      amount,
    );
    return { secret, method: choice.pm };
  } catch {
    return null;
  }
}
