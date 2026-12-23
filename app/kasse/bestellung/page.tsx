import { cardChoice } from "@/lib/shopware/submission-store";
import { readSessionToken } from "@/lib/shopware/session";
import { paymentKind, stripeMethod } from "@/lib/shopware/payment-methods";
import { cardOptions } from "@/lib/shopware/stripe";
import { CardConfirmation } from "./card-confirmation";
import { signOut } from "@/app/konto/actions";
import { Order } from "@/components/account/order";
import { orderState } from "@/lib/shopware/account-orders";
import { releasePolicy } from "@/lib/release";
import { paymentNeedsRetry } from "@/lib/shopware/payment";
import { PaymentSubmit } from "../payment-submit";
import Link from "next/link";
import { canCheckout, getCheckoutCustomer } from "@/lib/shopware/account";
import {
  confirmedOrder,
  prepaymentReference,
} from "@/lib/shopware/confirmation";
import { isShopwareId } from "@/lib/shopware/urls";
import { notFound } from "next/navigation";

import { pay } from "../../warenkorb/actions";
export default async function Confirmation({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; fehler?: string }>;
}) {
  const { id, fehler } = await searchParams;
  const customer = await getCheckoutCustomer();
  if (
    typeof id !== "string" ||
    !isShopwareId(id) ||
    !customer ||
    !canCheckout(customer)
  )
    notFound();
  const order = await confirmedOrder(id, customer);
  if (!order) notFound();
  const reference = prepaymentReference(order);
  const transaction = order.transactions?.[0];
  const state = transaction?.stateMachineState?.technicalName;
  const card = transaction?.paymentMethod?.technicalName === stripeMethod;
  const options =
    card &&
    transaction?.paymentMethod &&
    paymentKind(transaction.paymentMethod) === "card" &&
    state === "open" &&
    order.stateMachineState?.technicalName !== "cancelled"
      ? await cardOptions(customer).catch(() => undefined)
      : undefined;
  const token = options && (await readSessionToken());
  const choice = token
    ? await cardChoice(token, id).catch(() => undefined)
    : undefined;
  return (
    <section className="commerce-page">
      <h1>Bestellung eingegangen</h1>
      <Order order={order} confirmation />
      <p>Zahlungsart: {transaction?.paymentMethod?.name || "Wird geladen"}</p>
      <p>
        {state === "paid"
          ? "Zahlung eingegangen."
          : state === "open"
            ? "Zahlung offen."
            : "Zahlungsstatus: " + orderState(transaction?.stateMachineState)}
      </p>
      {options && (
        <CardConfirmation
          cards={options}
          id={id}
          last4={choice?.last4}
          amount={order.amountTotal}
        />
      )}
      {reference && (
        <section>
          <h2>Überweisung vor Versand</h2>
          <p>
            Betrag:{" "}
            {new Intl.NumberFormat("de-DE", {
              style: "currency",
              currency: order.currency.isoCode,
            }).format(order.amountTotal)}
            <br />
            Verwendungszweck: {reference}
          </p>
          {process.env.VIERO_TRANSFER_RECIPIENT &&
          process.env.VIERO_TRANSFER_IBAN ? (
            <p>
              Empfänger: {process.env.VIERO_TRANSFER_RECIPIENT}
              <br />
              IBAN: {process.env.VIERO_TRANSFER_IBAN}
              {process.env.VIERO_TRANSFER_BIC && (
                <>
                  <br />
                  BIC: {process.env.VIERO_TRANSFER_BIC}
                </>
              )}
            </p>
          ) : (
            <p>
              Bitte erfragen Sie die Bankverbindung beim Viero-Kundenservice,
              falls sie Ihnen noch nicht vorliegt.
            </p>
          )}
        </section>
      )}
      {customer.guest ? (
        <form action={signOut}>
          <p>
            Bitte notieren Sie Ihre Bestellnummer. Nach dem Abmelden können Sie
            diese Seite nicht mehr aufrufen.
          </p>
          <button type="submit">Gastsitzung beenden</button>
        </form>
      ) : (
        <Link href="/konto">Meine Bestellungen</Link>
      )}
      {(fehler || state === "failed" || state === "cancelled") &&
        state !== "paid" && (
          <p role="alert">
            {state === "cancelled"
              ? "Die Zahlung wurde abgebrochen."
              : "Die Zahlung konnte nicht abgeschlossen werden."}
          </p>
        )}
      {!card &&
        releasePolicy().writes &&
        order.stateMachineState?.technicalName !== "cancelled" &&
        paymentNeedsRetry(transaction?.paymentMethod?.technicalName, state) && (
          <form className="purchase-controls" action={pay}>
            <input type="hidden" name="id" value={id} />
            <PaymentSubmit label="Zur Zahlung" />
          </form>
        )}
    </section>
  );
}
