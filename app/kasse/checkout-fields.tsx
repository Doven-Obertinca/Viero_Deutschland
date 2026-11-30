"use client";
import { PaymentOptions } from "./payment-options";
import { useActionState } from "react";
import { saveCheckout } from "./settings";
import type { checkoutDetails } from "@/lib/shopware/checkout";
export function CheckoutFields({
  data,
  methods,
}: {
  methods: boolean;
  data: Awaited<ReturnType<typeof checkoutDetails>>;
}) {
  const [error, action, pending] = useActionState(saveCheckout, "");

  const choices = (items: typeof data.countries) =>
    items.map((m) => (
      <option key={m.id} value={m.id}>
        {m.translated?.name || m.name}
      </option>
    ));
  const addresses = data.addresses.map((a) => (
    <option key={a.id} value={a.id}>
      {[
        a.company,
        a.firstName + " " + a.lastName,
        a.street,
        a.zipcode + " " + a.city,
      ]
        .filter(Boolean)
        .join(", ")}
    </option>
  ));
  return (
    <div className="checkout-fields">
      <form action={action}>
        <input
          type="hidden"
          name="mode"
          value={methods ? "methods" : "addresses"}
        />
        {!methods && (
          <>
            {" "}
            <label>
              Rechnungsadresse
              <select name="billing" defaultValue={data.billing} required>
                {addresses}
              </select>
            </label>
            <label>
              Lieferadresse
              <select name="shipping" defaultValue={data.shipping} required>
                {addresses}
              </select>
            </label>
          </>
        )}
        {methods && (
          <>
            {" "}
            <label>
              Versandart
              <select name="delivery" defaultValue={data.delivery} required>
                {choices(data.methods[1])}
              </select>
            </label>
            <PaymentOptions methods={data.methods[0]} selected={data.payment} />
            {!data.methods[0].some(
              (m) => m.technicalName === "payment_invoicepayment",
            ) && (
              <p>
                Die Zahlung auf Rechnung ist ab Ihrer zweiten Bestellung mit
                einem registrierten Kundenkonto möglich.
              </p>
            )}
          </>
        )}
        <button
          disabled={
            pending ||
            (methods && (!data.methods[0].length || !data.methods[1].length))
          }
        >
          {methods
            ? "Weiter zur Bestellprüfung"
            : "Weiter zu Versand und Zahlung"}
        </button>
      </form>
      {!methods && (
        <details>
          <summary>Neue Rechnungs- oder Lieferadresse eingeben</summary>
          <form action={action}>
            <input type="hidden" name="mode" value="address" />
            <label>
              Verwenden als
              <select name="for">
                <option value="shipping">Lieferadresse</option>
                <option value="billing">Rechnungsadresse</option>
              </select>
            </label>
            {Object.entries({
              company: "Firma",
              firstName: "Vorname",
              lastName: "Nachname",
              street: "Straße und Hausnummer",
              zipcode: "PLZ",
              city: "Ort",
            }).map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  required={name !== "company"}
                  maxLength={255}
                />
              </label>
            ))}
            <label>
              Land
              <select name="countryId" required>
                {choices(data.countries)}
              </select>
            </label>
            <button disabled={pending}>Adresse speichern und verwenden</button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
