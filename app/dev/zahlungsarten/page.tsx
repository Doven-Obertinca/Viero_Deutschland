import { paymentOrder } from "@/lib/shopware/payment-methods";
import { notFound } from "next/navigation";
import { PaymentOptions } from "../../kasse/payment-options";
export const metadata = {
  title: "Viero Zahlungsarten – Vorschau",
  robots: { index: false, follow: false },
};
export default function PaymentPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  const names = paymentOrder;
  return (
    <section className="commerce-page">
      <h1>Zahlungsarten</h1>
      <p>
        Designvorschau mit Beispieldaten. Die Auswahl löst keine Zahlung aus.
      </p>
      <PaymentOptions methods={names.map((name) => ({ id: name, name }))} />
    </section>
  );
}
