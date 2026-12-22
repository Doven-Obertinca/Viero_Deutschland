// Recognize native methods and the verified custom transfer method.
// Other provider method IDs are configured server-side because plugin names vary.
// Never infer a payment integration from its editable display name.
type Environment = Record<string, string | undefined>;
type Kind = keyof typeof paymentLabels;
export function configuredPayments(env: Environment): Kind[] {
  const enabled: Kind[] = [];
  const valid = (id?: string) => /^[a-f0-9]{32}$/i.test(id ?? "");
  if (env.VIERO_TRANSFER_RECIPIENT?.trim() && env.VIERO_TRANSFER_IBAN?.trim())
    enabled.push("prepayment");
  if (env.VIERO_INVOICE_VERIFIED === "true") enabled.push("invoice");
  if (
    env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID !==
    env.SHOPWARE_CREDIT_CARD_METHOD_ID
  ) {
    if (valid(env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID)) enabled.push("transfer");
    if (valid(env.SHOPWARE_CREDIT_CARD_METHOD_ID)) enabled.push("card");
  }
  return enabled;
}
export function paymentKind(
  method: { id?: string; technicalName?: string | null; active?: boolean },
  env: Environment = process.env,
): Kind | null {
  if (method.active === false) return null;
  const kind = identify(method, env);
  if (!kind) return null;
  // Production preview must reflect the same method restrictions as launch.
  if (
    env.VIERO_RELEASE_MODE !== "live" &&
    env.SHOPWARE_ENVIRONMENT !== "production"
  )
    return kind;
  if (
    kind === "transfer" &&
    method.id !== env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID
  )
    return null;
  return configuredPayments(env).includes(kind) ? kind : null;
}
function identify(
  method: {
    id?: string;
    technicalName?: string | null;
  },
  env: Environment,
): "prepayment" | "invoice" | "transfer" | "card" | null {
  if (method.technicalName === "payment_prepayment") return "prepayment";
  if (method.technicalName === "payment_invoicepayment") return "invoice";
  if (method.technicalName === "direktueberweisung") return "transfer";
  if (method.id && method.id === env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID)
    return "transfer";
  if (method.id && method.id === env.SHOPWARE_CREDIT_CARD_METHOD_ID)
    return "card";
  return null;
}

export const paymentLabels = {
  prepayment: "Vorkasse",
  invoice: "Rechnung",
  transfer: "Direktüberweisung",
  card: "Kreditkarte",
};
