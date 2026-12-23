"use client";
import { useState, useRef } from "react";
import { loadStripe } from "@stripe/stripe-js/pure";
import { prepareCard } from "./confirm";
import { CardFields } from "../payment-options";
import type { CardOptions } from "@/lib/shopware/stripe";

export function CardConfirmation({
  cards,
  id,
  last4,
  amount,
}: {
  cards: CardOptions;
  id: string;
  last4?: string;
  amount: number;
}) {
  const tokenizeRef = useRef<null | (() => Promise<string>)>(null);
  const [replace, setReplace] = useState(!last4);
  const [state, setState] = useState<
    "ready" | "pending" | "error" | "submitted"
  >("ready");
  if (state === "submitted")
    return (
      <p role="status">
        Die Zahlung wird geprüft.{" "}
        <a href={"/kasse/bestellung?id=" + id}>Status aktualisieren</a>
      </p>
    );
  return (
    <form
      className="checkout-fields"
      onSubmit={async (e) => {
        e.preventDefault();
        if (state === "pending") return;
        const form = new FormData(e.currentTarget);
        setState("pending");
        try {
          const stripe = await loadStripe(cards.key, { locale: "de" });
          if (!stripe) throw Error();
          const pm = replace ? await tokenizeRef.current?.() : undefined;
          if (replace && !pm) throw Error();
          const payment = await prepareCard(
            id,
            amount,
            pm,
            form.get("saveCard") === "on",
          );
          if (!payment) throw Error();
          const { error } = await stripe.confirmCardPayment(payment.secret, {
            payment_method: payment.method,
          });
          if (error) throw Error();
          setState("submitted");
        } catch {
          setState("error");
        }
      }}
    >
      <fieldset disabled={state === "pending"}>
        <legend>Kartenzahlung</legend>
        {replace ? (
          <CardFields cards={cards} tokenizeRef={tokenizeRef} />
        ) : (
          <p>
            Karte •••• {last4}{" "}
            <button type="button" onClick={() => setReplace(true)}>
              Andere Karte
            </button>
          </p>
        )}
        <button type="submit">
          {state === "pending"
            ? "Zahlung wird geprüft …"
            : new Intl.NumberFormat("de-DE", {
                style: "currency",
                currency: "EUR",
              }).format(amount) + " per Karte bezahlen"}
        </button>
        {state === "error" && (
          <p role="alert">
            Die Zahlung konnte nicht bestätigt werden. Bitte prüfen Sie zuerst
            den Bestellstatus. Sie können diese Bestellung erneut bezahlen, ohne
            sie neu anzulegen.
          </p>
        )}
      </fieldset>
    </form>
  );
}
