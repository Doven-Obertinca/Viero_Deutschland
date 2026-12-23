type Environment = Record<string, string | undefined>;
export const paymentLabels = {
  card: "Karte",
  transfer: "Direkte Banküberweisung",
  invoice: "Rechnung",
  prepayment: "Vorkasse",
};
type Kind = keyof typeof paymentLabels;
export const stripeMethod = "viero_stripe_card";
export const paymentOrder = Object.values(paymentLabels);
const valid = (id?: string) => /^[a-f0-9]{32}$/.test(id ?? "");

// This adapter is intentionally restricted to an isolated Stripe sandbox.
export function sandboxCards(env: Environment) {
  return (
    env.VIERO_STRIPE_TEST_VERIFIED === "true" &&
    env.SHOPWARE_ENVIRONMENT === "staging" &&
    env.VIERO_RELEASE_MODE === "staging" &&
    env.VIERO_STAGING_WRITES === "true" &&
    env.VIERO_LAUNCH_APPROVED === "false" &&
    env.STRIPE_SECRET_KEY?.startsWith("sk_test_") &&
    env.STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") &&
    env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") &&
    !!env.SHOPWARE_PAYMENT_CLIENT_ID &&
    !!env.SHOPWARE_PAYMENT_CLIENT_SECRET &&
    !!env.UPSTASH_REDIS_REST_URL &&
    !!env.UPSTASH_REDIS_REST_TOKEN &&
    valid(env.SHOPWARE_CREDIT_CARD_METHOD_ID) &&
    env.SHOPWARE_CREDIT_CARD_METHOD_ID !==
      env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID
  );
}
export function configuredPayments(env: Environment): Kind[] {
  const enabled: Kind[] = [];
  if (sandboxCards(env)) enabled.push("card");
  const bank =
    env.VIERO_TRANSFER_RECIPIENT?.trim() && env.VIERO_TRANSFER_IBAN?.trim();
  if (
    bank &&
    valid(env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID) &&
    env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID !==
      env.SHOPWARE_CREDIT_CARD_METHOD_ID &&
    env.VIERO_DIRECT_TRANSFER_VERIFIED === "true"
  )
    enabled.push("transfer");
  if (env.VIERO_INVOICE_VERIFIED === "true") enabled.push("invoice");
  if (bank) enabled.push("prepayment");
  return enabled;
}
type Method = { id?: string; technicalName?: string | null; active?: boolean };
export function paymentKind(
  method: Method,
  env: Environment = process.env,
): Kind | null {
  if (method.active === false) return null;
  const enabled = configuredPayments(env);
  switch (method.technicalName) {
    case stripeMethod:
      return enabled.includes("card") &&
        method.id === env.SHOPWARE_CREDIT_CARD_METHOD_ID
        ? "card"
        : null;
    case "direktueberweisung":
      return enabled.includes("transfer") &&
        method.id === env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID
        ? "transfer"
        : null;
    case "payment_invoicepayment":
      return enabled.includes("invoice") ? "invoice" : null;
    case "payment_prepayment":
      return enabled.includes("prepayment") ? "prepayment" : null;
    default:
      return null;
  }
}
export function checkoutPayments<T extends Method>(
  methods: T[],
  invoice: boolean,
  env: Environment = process.env,
) {
  const choices = methods.flatMap((m) => {
    const kind = paymentKind(m, env);
    return kind && m.id && (kind !== "invoice" || invoice)
      ? [{ ...m, name: paymentLabels[kind], translated: null }]
      : [];
  });
  return paymentOrder.flatMap((label) => {
    const matching = choices.filter((m) => m.name === label);
    return matching.length === 1 ? matching : [];
  });
}
