"use client";
import { PaymentOptions } from "./payment-options";
import type { CardOptions } from "@/lib/shopware/stripe";
import { useActionState, useState, useRef } from "react";
import { saveCheckout } from "./settings";
import type { checkoutDetails } from "@/lib/shopware/checkout";
export function CheckoutFields({
  data,
  cards,
  methods,
}: {
  methods: boolean;
  cards?: CardOptions;
  data: Awaited<ReturnType<typeof checkoutDetails>>;
}) {
  const tokenizeRef = useRef<null | (() => Promise<string>)>(null);
  const [error, action, pending] = useActionState(
    async (previous: string, form: FormData) => {
      if (
        methods &&
        data.methods[0].some(
          (m) => m.id === form.get("payment") && m.name === "Karte",
        )
      ) {
        try {
          const id = await tokenizeRef.current?.();
          if (!id) throw Error();
          form.set("stripeMethod", id);
        } catch {
          return "Bitte prüfen Sie Ihre Kartendaten und versuchen Sie es erneut.";
        }
      }
      return saveCheckout(previous, form);
    },
    "",
  );

  const [source, setSource] = useState("");
  const original = data.addresses.find((a) => a.id === source);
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
            <PaymentOptions
              cards={cards}
              tokenizeRef={tokenizeRef}
              methods={data.methods[0]}
              selected={data.payment}
            />
            {!data.methods[0].some(
              (m) => m.technicalName === "payment_invoicepayment",
            ) && (
              <p>
                Die Zahlung auf Rechnung ist für diese Bestellung nicht
                verfügbar.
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
          <summary>Adresse hinzufügen oder als Kopie bearbeiten</summary>
          <label>
            Vorlage
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="">Neue Adresse</option>
              {addresses}
            </select>
          </label>
          <form key={source} action={action}>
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
                  defaultValue={original?.[name as keyof typeof original] ?? ""}
                  required={name !== "company"}
                  maxLength={255}
                />
              </label>
            ))}
            <label>
              Land
              <select
                name="countryId"
                defaultValue={original?.countryId ?? ""}
                required
              >
                <option value="">Land wählen</option>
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
