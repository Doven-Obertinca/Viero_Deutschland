"use client";
import { useEffect, useState, useMemo, type RefObject, Fragment } from "react";
import {
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement,
  Elements,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import {
  faCcVisa,
  faCcMastercard,
  faCcAmex,
} from "@fortawesome/free-brands-svg-icons";
import type { CardOptions } from "@/lib/shopware/stripe";

type Tokenizer = RefObject<null | (() => Promise<string>)>;
function Brands() {
  return (
    <span className="card-brands">
      {[faCcVisa, faCcMastercard, faCcAmex].map(({ icon, iconName }, i) => (
        <svg
          key={iconName}
          role="img"
          aria-label={["Visa", "Mastercard", "American Express"][i]}
          viewBox={`0 0 ${icon[0]} ${icon[1]}`}
        >
          <path fill="currentColor" d={String(icon[4])} />
        </svg>
      ))}
      <span aria-label="Weitere Karten">+ weitere</span>
    </span>
  );
}
function Fields({
  cards,
  tokenizeRef,
}: {
  cards: CardOptions;
  tokenizeRef: Tokenizer;
}) {
  const stripe = useStripe(),
    elements = useElements();
  const [chosen, setChosen] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    tokenizeRef.current = async () => {
      if (chosen) return chosen;
      const card = elements?.getElement(CardNumberElement);
      if (!stripe || !card) throw Error();
      const result = await stripe.createPaymentMethod({ type: "card", card });
      if (!result.paymentMethod) throw Error();
      return result.paymentMethod.id;
    };
    return () => {
      tokenizeRef.current = null;
    };
  }, [chosen, elements, stripe, tokenizeRef]);
  const style = { base: { fontSize: "16px", color: "#263e39" } };
  return (
    <div className="viero-card">
      {cards.cards.length > 0 && (
        <select
          aria-label="Gespeicherte Karte"
          value={chosen}
          onChange={(e) => setChosen(e.target.value)}
        >
          <option value="">Neue Karte</option>
          {cards.cards.map((m) => (
            <option value={m.id} key={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      )}
      {!chosen && (
        <>
          <div>
            Kartennummer
            <CardNumberElement
              options={{ style, showIcon: true, disableLink: true }}
              onLoadError={() => setFailed(true)}
            />
          </div>
          <div className="viero-card-pair">
            <div>
              Ablaufdatum (MM/JJ)
              <CardExpiryElement options={{ style, placeholder: "MM/JJ" }} />
            </div>
            <div>
              Sicherheitscode
              <CardCvcElement options={{ style, placeholder: "Prüfziffer" }} />
            </div>
          </div>
          {cards.registered && (
            <label>
              <input type="checkbox" name="saveCard" />
              Zahlungsinformationen in meinem Konto für zukünftige Käufe
              speichern.
            </label>
          )}
          {failed && (
            <p role="alert">Das sichere Kartenformular ist nicht verfügbar.</p>
          )}
        </>
      )}
    </div>
  );
}
export function CardFields({
  cards,
  tokenizeRef,
}: {
  cards: CardOptions;
  tokenizeRef: Tokenizer;
}) {
  const stripe = useMemo(
    () =>
      typeof window !== "undefined"
        ? loadStripe(cards.key, { locale: "de" })
        : null,
    [cards.key],
  );
  return (
    <Elements stripe={stripe}>
      <Fields cards={cards} tokenizeRef={tokenizeRef} />
    </Elements>
  );
}
export function PaymentOptions({
  methods,
  selected,
  cards,
  tokenizeRef,
}: {
  methods: { id: string; name: string }[];
  selected?: string;
  cards?: CardOptions;
  tokenizeRef?: Tokenizer;
}) {
  const [active, setActive] = useState(selected);
  const visible = methods.filter(
    (m) => m.name !== "Karte" || cards || !tokenizeRef,
  );
  return (
    <fieldset className="payment-options">
      <legend>Zahlungsart auswählen</legend>
      {visible.map((m) => (
        <Fragment key={m.id}>
          <label>
            <input
              type="radio"
              name="payment"
              value={m.id}
              required
              checked={active === m.id}
              onChange={() => setActive(m.id)}
            />
            <span>{m.name}</span>
            {m.name === "Karte" && <Brands />}
          </label>
          {active === m.id &&
            (m.name === "Karte" && cards && tokenizeRef ? (
              <CardFields cards={cards} tokenizeRef={tokenizeRef} />
            ) : (
              <p className="payment-note">
                {m.name === "Karte"
                  ? "Stripe-Testkonfiguration erforderlich."
                  : m.name === "Direkte Banküberweisung"
                    ? "Überweisen Sie direkt auf unser Bankkonto. Verwenden Sie Ihre Bestellnummer. Versand nach Zahlungseingang."
                    : m.name === "Rechnung"
                      ? "Bitte beachten Sie das Zahlungsziel auf Ihrer Rechnung."
                      : "Bitte überweisen Sie den Betrag im Voraus. Den Verwendungszweck finden Sie in Ihrer Bestellbestätigung."}
              </p>
            ))}
        </Fragment>
      ))}
      {!visible.length && (
        <p>Für diese Lieferung ist derzeit keine Zahlungsart verfügbar.</p>
      )}
    </fieldset>
  );
}
