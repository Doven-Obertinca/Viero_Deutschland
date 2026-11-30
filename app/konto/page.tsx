import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/shopware/account";
import {
  getAccountOrders,
  orderState,
  type AccountOrder,
} from "@/lib/shopware/account-orders";
import { signOut } from "./actions";
import styles from "@/components/account/dashboard.module.css";
export const metadata = { title: "Mein Konto" };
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
function Order({ order }: { order: AccountOrder }) {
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
      <details className={styles.details}>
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
          <Link href={`/kasse/bestellung?id=${order.id}`}>
            Zahlungsdetails öffnen
          </Link>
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
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ seite?: string }>;
}) {
  const customer = await getCustomer();
  if (!customer) redirect("/konto/anmelden");
  const { seite } = await searchParams;
  const page = /^\d{1,6}$/.test(seite || "") ? Math.max(1, Number(seite)) : 1;
  const history = await getAccountOrders(page).catch(() => null);
  const orders = history?.orders.elements || [];
  const total = history?.orders.total;
  return (
    <div className={styles.dashboard}>
      <header className={styles.welcome}>
        <div>
          <p className="eyebrow">VIERO / MEIN KONTO</p>
          <h1>Guten Tag, {customer.firstName}.</h1>
          <p>Ihre Materialien. Ihre Bestellungen. Alles im Blick.</p>
        </div>
        <Link className={styles.primary} href="/produkte">
          Materialien entdecken
        </Link>
      </header>
      <div className={styles.layout}>
        <section aria-labelledby="orders-title" className={styles.history}>
          <div className={styles.sectionHeader}>
            <div>
              <p className={styles.caption}>BESTELLÜBERSICHT</p>
              <h2 id="orders-title">Ihre Bestellungen</h2>
            </div>
            {history && total != null && (
              <span className={styles.count}>{total} insgesamt</span>
            )}
          </div>
          <p className={styles.explainer}>
            Produkte, Zahlungsstand und Lieferdetails zu jeder Bestellung.
          </p>
          {!history ? (
            <div className={styles.empty} role="alert">
              <h3>Bestellungen momentan nicht abrufbar</h3>
              <p>
                Bitte versuchen Sie es erneut. Ihre Bestellungen bleiben
                gespeichert.
              </p>
              <Link href={`/konto?seite=${page}`}>Erneut laden</Link>
            </div>
          ) : orders.length ? (
            orders.map((order) => <Order order={order} key={order.id} />)
          ) : (
            <div className={styles.empty}>
              <h3>
                {page > 1
                  ? "Keine weiteren Bestellungen"
                  : "Ihre nächste Idee beginnt hier."}
              </h3>
              <p>
                {page > 1
                  ? "Gehen Sie zurück zu Ihren bisherigen Bestellungen."
                  : "Sobald Sie bestellt haben, finden Sie hier Ihre Produkte und alle Bestelldetails."}
              </p>
              <Link href={page > 1 ? "/konto" : "/produkte"}>
                {page > 1 ? "Zur ersten Seite" : "Produkte entdecken"}
              </Link>
            </div>
          )}
          {history && (
            <nav aria-label="Bestellseiten" className={styles.pagination}>
              {page > 1 && (
                <Link href={`/konto?seite=${page - 1}`}>Zurück</Link>
              )}
              <span>Seite {page}</span>
              {(total != null ? page * 10 < total : orders.length === 10) && (
                <Link href={`/konto?seite=${page + 1}`}>
                  Weitere Bestellungen
                </Link>
              )}
            </nav>
          )}
        </section>
        <aside className={styles.sidebar}>
          <section className={styles.account}>
            <p className={styles.caption}>IHR KUNDENKONTO</p>
            <h2>Ihre Kontaktdaten</h2>
            <dl>
              <dt>Name</dt>
              <dd>
                {customer.firstName} {customer.lastName}
              </dd>
              <dt>E-Mail-Adresse</dt>
              <dd>{customer.email}</dd>
            </dl>
            <form action={signOut}>
              <button type="submit">Sicher abmelden</button>
            </form>
          </section>
          <section className={styles.help}>
            <h2>Wir sind für Sie da.</h2>
            <p>
              Fragen zu Materialien, Ihrer Lieferung oder Rechnungsunterlagen?
              Unser Team hilft Ihnen weiter.
            </p>
            <Link href="/kontakt">Kontakt aufnehmen</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
