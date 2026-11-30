// Recognize native methods and the verified custom transfer method.
// Other provider method IDs are configured server-side because plugin names vary.
// Never infer a payment integration from its editable display name.
export function paymentKind(method: {
  id?: string;
  technicalName?: string | null;
}): "prepayment" | "invoice" | "transfer" | "card" | null {
  if (method.technicalName === "payment_prepayment") return "prepayment";
  if (method.technicalName === "payment_invoicepayment") return "invoice";
  if (method.technicalName === "direktueberweisung") return "transfer";
  if (method.id && method.id === process.env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID)
    return "transfer";
  if (method.id && method.id === process.env.SHOPWARE_CREDIT_CARD_METHOD_ID)
    return "card";
  return null;
}

export const paymentLabels = {
  prepayment: "Vorkasse",
  invoice: "Rechnung",
  transfer: "Direktüberweisung",
  card: "Kreditkarte",
};
