import { Order } from "@/components/account/order";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/shopware/account";
import { pendingMessage, isPendingBusiness } from "@/lib/shopware/account";
import { getAccountOrders } from "@/lib/shopware/account-orders";
import { signOut } from "./actions";
import styles from "@/components/account/dashboard.module.css";
export const metadata = { title: "Mein Konto" };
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
          {isPendingBusiness(customer) && <p role="status">{pendingMessage}</p>}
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
