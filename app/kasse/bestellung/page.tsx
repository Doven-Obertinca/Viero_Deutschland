import { paymentNeedsRetry } from "@/lib/shopware/payment";
import { PaymentSubmit } from "../payment-submit";
import Link from "next/link";
import { canPurchase, getCustomer } from "@/lib/shopware/account";
import { storeRequest } from "@/lib/shopware/client";
import { isShopwareId } from "@/lib/shopware/urls";
import { notFound } from "next/navigation";
import { z } from "zod";
import { pay } from "../../warenkorb/actions";
export default async function Confirmation({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; fehler?: string }>;
}) {
  const { id, fehler } = await searchParams;
  if (!id || !isShopwareId(id) || !canPurchase(await getCustomer())) notFound();
  const result = await storeRequest(
    "/order",
    z.object({
      orders: z.object({
        elements: z.array(
          z.object({
            id: z.string(),
            amountTotal: z.number(),
            currency: z.object({ isoCode: z.string() }),
            orderNumber: z.string(),
            transactions: z
              .array(
                z.object({
                  paymentMethod: z
                    .object({
                      name: z.string(),
                      technicalName: z.string().nullish(),
                    })
                    .nullish(),
                  stateMachineState: z
                    .object({ technicalName: z.string() })
                    .nullish(),
                }),
              )
              .nullish(),
          }),
        ),
      }),
    }),
    {
      body: {
        ids: [id],
        associations: {
          currency: {},
          transactions: {
            sort: [{ field: "createdAt", order: "DESC" }],
            associations: { stateMachineState: {}, paymentMethod: {} },
          },
        },
      },
    },
  );
  const order = result.orders.elements.find((o) => o.id === id);
  if (!order) notFound();
  const transaction = order.transactions?.[0];
  const state = transaction?.stateMachineState?.technicalName;
  return (
    <section className="commerce-page">
      <h1>Bestellung eingegangen</h1>
      <p>Ihre Bestellnummer lautet {order.orderNumber}.</p>
      <p>Zahlungsart: {transaction?.paymentMethod?.name || "Wird geladen"}</p>
      <p>
        {state === "paid"
          ? "Zahlung eingegangen."
          : state === "open"
            ? "Zahlung offen."
            : ""}
      </p>
      {transaction?.paymentMethod?.technicalName === "payment_prepayment" &&
        state === "open" && (
          <section>
            <h2>Überweisung per Vorkasse</h2>
            <p>
              Betrag:{" "}
              {new Intl.NumberFormat("de-DE", {
                style: "currency",
                currency: order.currency.isoCode,
              }).format(order.amountTotal)}
              <br />
              Verwendungszweck: {order.orderNumber}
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
      <Link href="/konto">Meine Bestellungen</Link>
      {fehler && (
        <p role="alert">Die Zahlung konnte nicht abgeschlossen werden.</p>
      )}
      {paymentNeedsRetry(transaction?.paymentMethod?.technicalName, state) && (
        <form className="purchase-controls" action={pay}>
          <input type="hidden" name="id" value={id} />
          <PaymentSubmit label="Zur Zahlung" />
        </form>
      )}
    </section>
  );
}
