import Link from "next/link";
import { orderState, type AccountOrder } from "@/lib/shopware/account-orders";
import styles from "./dashboard.module.css";
const date = (value: string) =>
  Number.isNaN(Date.parse(value))
    ? "Noch nicht verfügbar"
    : new Intl.DateTimeFormat("de-DE", {
        dateStyle: "medium",
        timeZone: "Europe/Berlin",
      }).format(new Date(value));
function Address({
  value,
}: {
  value: NonNullable<AccountOrder["billingAddress"]>;
}) {
  return (
    <address>
      {value.company && (
        <>
          {value.company}
          <br />
        </>
      )}
      {value.firstName} {value.lastName}
      <br />
      {value.street}
      <br />
      {value.additionalAddressLine1 && (
        <>
          {value.additionalAddressLine1}
          <br />
        </>
      )}
      {value.zipcode} {value.city}
      {value.country && (
        <>
          <br />
          {value.country.name}
        </>
      )}
    </address>
  );
}
export function Order({
  order,
  confirmation = false,
}: {
  order: AccountOrder;
  confirmation?: boolean;
}) {
  const money = (value: number) =>
    new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: order.currency?.isoCode || "EUR",
    }).format(value);
  const transaction = order.transactions?.[0];
  const items = order.lineItems || [];
  return (
    <article className={styles.order}>
      <header className={styles.orderHeader}>
        <div>
          <p className={styles.caption}>
            Bestellt am {date(order.orderDateTime)}
          </p>
          <h3>Bestellung {order.orderNumber}</h3>
        </div>
        <span className={styles.badge}>
          {orderState(order.stateMachineState)}
        </span>
      </header>
      <div className={styles.products}>
        {items.length ? (
          items.map((item) => (
            <div className={styles.product} key={item.id}>
              <span className={styles.quantity}>{item.quantity} ×</span>
              <div>
                <strong>{item.label}</strong>
                {item.payload?.productNumber && (
                  <p>Art.-Nr. {item.payload.productNumber}</p>
                )}
                {item.payload?.options?.map((option, i) => (
                  <p key={i}>
                    {option.group}: {option.option}
                  </p>
                ))}
                <p>{money(item.unitPrice)} / Stück</p>
              </div>
              <strong className={styles.linePrice}>
                {money(item.totalPrice)}
              </strong>
            </div>
          ))
        ) : (
          <p>Die Bestellpositionen sind momentan nicht verfügbar.</p>
        )}
      </div>
      <div className={styles.orderFooter}>
        <div>
          <span className={styles.caption}>Zahlung</span>
          <p>
            {orderState(transaction?.stateMachineState)}
            {transaction?.paymentMethod &&
              ` · ${transaction.paymentMethod.name}`}
          </p>
        </div>
        <div>
          <span className={styles.caption}>Lieferung</span>
          <p>
            {order.deliveries?.length
              ? order.deliveries
                  .map((d) => orderState(d.stateMachineState))
                  .join(" · ")
              : "Noch nicht verfügbar"}
          </p>
        </div>
        <div className={styles.total}>
          <span className={styles.caption}>Gesamtbetrag</span>
          <p>{money(order.amountTotal)}</p>
        </div>
      </div>
      <details open={confirmation} className={styles.details}>
        <summary>
          Lieferung, Adressen & Preisdetails <span aria-hidden="true">＋</span>
        </summary>
        <div className={styles.detailGrid}>
          <section>
            <h4>Rechnungsadresse</h4>
            {order.billingAddress ? (
              <Address value={order.billingAddress} />
            ) : (
              <p>Noch nicht verfügbar.</p>
            )}
          </section>
          <section>
            <h4>Preisübersicht</h4>
            <dl className={styles.prices}>
              {order.amountNet != null && (
                <>
                  <dt>Nettobetrag</dt>
                  <dd>{money(order.amountNet)}</dd>
                </>
              )}
              {order.price?.calculatedTaxes?.map((tax, i) => (
                <div className={styles.taxRow} key={i}>
                  <dt>MwSt. {tax.taxRate} %</dt>
                  <dd>{money(tax.tax)}</dd>
                </div>
              ))}
              {order.shippingTotal != null && (
                <>
                  <dt>Versand (enthalten)</dt>
                  <dd>{money(order.shippingTotal)}</dd>
                </>
              )}
              <dt>
                Gesamtbetrag
                {order.price?.taxStatus === "gross" ? " inkl. MwSt." : ""}
              </dt>
              <dd>{money(order.amountTotal)}</dd>
            </dl>
            {order.price?.taxStatus === "tax-free" && (
              <p>Steuerfreie Bestellung.</p>
            )}
          </section>
          {order.deliveries?.map((delivery, i) => (
            <section key={delivery.id}>
              <h4>Lieferung {order.deliveries!.length > 1 ? i + 1 : ""}</h4>
              <p>
                {delivery.shippingMethod?.name} ·{" "}
                {orderState(delivery.stateMachineState)}
              </p>
              {delivery.shippingOrderAddress && (
                <Address value={delivery.shippingOrderAddress} />
              )}
              {delivery.shippingDateEarliest && (
                <p>
                  Voraussichtliches Lieferfenster:{" "}
                  {date(delivery.shippingDateEarliest)}
                  {delivery.shippingDateLatest &&
                    ` – ${date(delivery.shippingDateLatest)}`}
                </p>
              )}
              {delivery.trackingCodes?.length ? (
                <p>Sendungsnummer: {delivery.trackingCodes.join(", ")}</p>
              ) : (
                <p>Eine Sendungsnummer liegt noch nicht vor.</p>
              )}
            </section>
          ))}
          {order.customerComment && (
            <section>
              <h4>Ihre Bestellnotiz</h4>
              <p className={styles.note}>{order.customerComment}</p>
            </section>
          )}
        </div>
        <div className={styles.actions}>
          {!confirmation && (
            <Link href={`/kasse/bestellung?id=${order.id}`}>
              Zahlungsdetails öffnen
            </Link>
          )}
          <Link
            href={`/kontakt?bestellung=${encodeURIComponent(order.orderNumber)}`}
          >
            Frage zur Bestellung
          </Link>
        </div>
      </details>
    </article>
  );
}
