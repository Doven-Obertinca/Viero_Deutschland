import { cardOptions } from "@/lib/shopware/stripe";
import { RegisterForm } from "@/components/account/register-form";
import styles from "@/components/account/registration.module.css";
import { Suspense } from "react";
import { RecommendationSection } from "@/components/recommendations/recommendation-section";
import { cartImages } from "@/lib/shopware/cart-images";
import { CartImage } from "@/components/product/cart-image";
import { PaymentSubmit } from "./payment-submit";
import { cookies } from "next/headers";
import {
  reviewKey,
  reviewCookie,
  validOrderPrice,
} from "@/lib/shopware/checkout-review";
import { readSessionToken } from "@/lib/shopware/session";
import { CheckoutFields } from "./checkout-fields";
import { checkoutDetails } from "@/lib/shopware/checkout";
import Link from "next/link";
import {
  canCheckout,
  getCheckoutCustomer,
  hasBusinessPrivileges,
} from "@/lib/shopware/account";
import { pendingMessage, isPendingBusiness } from "@/lib/shopware/account";
import { getContext } from "@/lib/shopware/context";
import { getCart, money } from "@/lib/shopware/cart";
import { order } from "../warenkorb/actions";
import { releasePolicy } from "@/lib/release";

const checkoutSteps = [
  { number: 1, label: "Adresse" },
  { number: 2, label: "Versand & Zahlung" },
  { number: 3, label: "Bestellung prüfen" },
];

function CheckoutProgress({ currentStep }: { currentStep: number }) {
  return (
    <nav className="viero-checkout-progress" aria-label="Bestellfortschritt">
      {checkoutSteps.map((step, index) => (
        <div
          className={`viero-checkout-step ${
            currentStep === step.number ? "is-active" : ""
          } ${currentStep > step.number ? "is-complete" : ""}`}
          key={step.number}
          aria-current={currentStep === step.number ? "step" : undefined}
        >
          <span className="viero-checkout-step-number">
            {currentStep > step.number ? "✓" : `0${step.number}`}
          </span>

          <span className="viero-checkout-step-label">{step.label}</span>

          {index < checkoutSteps.length - 1 && (
            <span className="viero-checkout-step-line" aria-hidden="true" />
          )}
        </div>
      ))}
    </nav>
  );
}

export default async function Checkout({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string; schritt?: string }>;
}) {
  const params = await searchParams;

  const customer = await getCheckoutCustomer();

  if (!customer && params.schritt === "gast")
    return (
      <main className={styles.page}>
        <h1>Als Gast bestellen</h1>
        <p>Ohne Passwort und ohne Kundenkonto. Alle Preise inklusive MwSt.</p>
        {!releasePolicy().writes && (
          <p role="status">
            Testmodus: Bestellungen können derzeit nicht abgeschlossen werden.
          </p>
        )}
        <RegisterForm
          personal
          guest
          disabled={!releasePolicy().writes}
          states={[]}
        />
        <Link href="/kasse">Zurück zur Anmeldung</Link>
      </main>
    );
  if (!customer || !canCheckout(customer)) {
    return (
      <main className="viero-checkout">
        <div className="viero-checkout-container">
          <div className="viero-checkout-intro">
            <span className="viero-checkout-eyebrow">
              VIERO DEUTSCHLAND / CHECKOUT
            </span>

            <h1>Willkommen bei Viero.</h1>

            <p>
              Für eine geschäftliche Bestellung melden Sie sich an oder erstellen
              ein Geschäftskundenkonto. Privat können Sie auch als Gast bestellen.
            </p>
          </div>

          <div className="viero-checkout-access">
            <div>
              <span className="viero-checkout-eyebrow">GESCHÄFTSKUNDEN</span>

              <h2>Ihr Zugang zur Viero Kollektion.</h2>

              <p>
                {customer
                  ? "Für die Bestellung ist ein freigeschaltetes Kundenkonto erforderlich."
                  : "Melden Sie sich an oder registrieren Sie Ihr Unternehmen."}
              </p>

              {!customer && (
                <Link
                  className="viero-checkout-button"
                  href="/konto/anmelden?weiter=kasse"
                >
                  Jetzt anmelden
                </Link>
              )}

              <Link
                className="viero-checkout-text-link"
                href="/konto/registrieren"
              >
                Geschäftskundenkonto erstellen
              </Link>
              <p>
                {!customer && (
                  <>
                    <Link href="/kasse?schritt=gast">Als Gast bestellen</Link>
                    <br />
                  </>
                )}
                <Link href="/konto/registrieren?typ=privat">
                  Privatkunde? Hier registrieren
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const [cart, ctx] = await Promise.all([getCart(), getContext()]);

  if (
    cart &&
    !hasBusinessPrivileges(customer) &&
    cart.price.taxStatus !== "gross"
  )
    return (
      <main className="commerce-page" role="alert">
        Bruttopreise sind derzeit nicht verfügbar. Bitte kontaktieren Sie uns.
      </main>
    );
  const images = await cartImages(cart?.lineItems ?? []);
  const currency = ctx.currency.isoCode;

  const fmt = (amount: number) => money(amount, currency);

  const hasItems = Boolean(cart?.lineItems.length);

  const details = hasItems ? await checkoutDetails() : null;

  const requested = params.schritt;

  const key =
    details && cart ? reviewKey(await readSessionToken(), cart, details) : null;

  const review =
    Boolean(key) &&
    requested === "pruefen" &&
    (await cookies()).get(reviewCookie)?.value === key;

  const methods =
    requested === "zahlung" || (requested === "pruefen" && !review);

  const currentStep = review ? 3 : methods ? 2 : 1;

  const title =
    currentStep === 3
      ? "Bestellung prüfen"
      : currentStep === 2
        ? "Versand und Zahlung"
        : "Rechnungs- und Lieferadresse";

  const description =
    currentStep === 3
      ? "Prüfen Sie Ihre Bestellung, bevor Sie sie verbindlich abschließen."
      : currentStep === 2
        ? "Wählen Sie die passende Versand- und Zahlungsart."
        : "Wählen Sie Ihre Rechnungs- und Lieferadresse.";

  const shippingTotal =
    cart?.deliveries.reduce(
      (total, delivery) => total + delivery.shippingCosts.totalPrice,
      0,
    ) ?? 0;

  const taxTotal =
    cart?.price.calculatedTaxes.reduce((total, tax) => total + tax.tax, 0) ?? 0;

  const cartQuantity =
    cart?.lineItems.reduce((total, item) => total + item.quantity, 0) ?? 0;

  return (
    <main className="viero-checkout">
      <div className="viero-checkout-container">
        {/* TOP NAVIGATION */}

        <div className="viero-checkout-topbar">
          <Link href="/warenkorb" className="viero-checkout-back">
            <span aria-hidden="true"></span>
            Zurück zum Warenkorb
          </Link>

          <span className="viero-checkout-secure">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            </svg>
            SICHERER CHECKOUT
          </span>
        </div>

        {/* INTRO */}

        <div className="viero-checkout-intro">
          <span className="viero-checkout-eyebrow">
            VIERO DEUTSCHLAND / CHECKOUT
          </span>

          <h1>{title}</h1>

          <p>{description}</p>
        </div>

        {/* PROGRESS */}
        {isPendingBusiness(customer) && <p role="status">{pendingMessage}</p>}

        {hasItems && <CheckoutProgress currentStep={currentStep} />}

        {/* ERROR */}

        {params.fehler && (
          <div className="viero-checkout-alert" role="alert">
            {params.fehler === "unklar" ? (
              <>
                Der Bestellstatus konnte nicht bestätigt werden. Bitte prüfen
                Sie zuerst{" "}
                {customer.guest ? (
                  "Ihr E-Mail-Postfach"
                ) : (
                  <Link href="/konto">Ihre Bestellungen</Link>
                )}
                , bevor Sie erneut bestellen. Eine erneute automatische
                Übermittlung erfolgt nicht.
              </>
            ) : (
              "Ihre Angaben konnten nicht vollständig verarbeitet werden. Bitte prüfen Sie Ihre Bestellung und versuchen Sie es erneut."
            )}
          </div>
        )}

        {!hasItems || !cart ? (
          <div className="viero-checkout-empty">
            <span className="viero-checkout-eyebrow">WARENKORB</span>

            <h2>Ihr Warenkorb ist noch leer.</h2>

            <p>
              Entdecken Sie die Viero Kollektion und finden Sie die passende
              Oberfläche für Ihr Projekt.
            </p>

            <Link href="/produkte" className="viero-checkout-button">
              Produkte entdecken
              <span aria-hidden="true"></span>
            </Link>
          </div>
        ) : (
          <div className="viero-checkout-layout">
            {/* MAIN CONTENT */}

            <div className="viero-checkout-main">
              <section className="viero-checkout-panel">
                <div className="viero-checkout-panel-heading">
                  <span className="viero-checkout-panel-index">
                    0{currentStep} / 03
                  </span>

                  <h2>
                    {review
                      ? "Ihre Auswahl"
                      : methods
                        ? "Versand & Zahlung"
                        : "Rechnung & Lieferung"}
                  </h2>

                  <p>
                    {review
                      ? "Alle Angaben auf einen Blick."
                      : methods
                        ? "Wählen Sie Ihre bevorzugten Optionen."
                        : "Verwenden Sie eine gespeicherte Adresse oder fügen Sie eine neue hinzu."}
                  </p>
                </div>

                <div className="viero-checkout-panel-body">
                  {details &&
                    (review ? (
                      <div className="viero-checkout-review">
                        {[
                          ["Rechnungsadresse", details.billing],
                          ["Lieferadresse", details.shipping],
                        ].map(([label, id]) => {
                          const address = details.addresses.find(
                            (address) => address.id === id,
                          );

                          return (
                            <div
                              className="viero-checkout-review-card"
                              key={label}
                            >
                              <span className="viero-checkout-review-label">
                                {label}
                              </span>

                              <p>
                                {[
                                  address?.company,
                                  address?.firstName,
                                  address?.lastName,
                                  address?.street,
                                  address?.zipcode,
                                  address?.city,
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              </p>
                            </div>
                          );
                        })}

                        <div className="viero-checkout-review-card">
                          <span className="viero-checkout-review-label">
                            Versandart
                          </span>

                          <p>
                            {details.methods[1].find(
                              (method) => method.id === details.delivery,
                            )?.name ?? "Nicht ausgewählt"}
                          </p>
                        </div>

                        <div className="viero-checkout-review-card">
                          <span className="viero-checkout-review-label">
                            Zahlungsart
                          </span>

                          <p>
                            {details.methods[0].find(
                              (method) => method.id === details.payment,
                            )?.name ?? "Nicht ausgewählt"}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="viero-checkout-fields">
                        <CheckoutFields
                          key={methods ? "methods" : "addresses"}
                          methods={methods}
                          cards={
                            methods &&
                            customer &&
                            details.methods[0].some((m) => m.name === "Karte")
                              ? await cardOptions(customer).catch(
                                  () => undefined,
                                )
                              : undefined
                          }
                          data={details}
                        />
                      </div>
                    ))}

                  {(methods || review) && (
                    <div className="viero-checkout-edit-links">
                      <Link href="/kasse">Adressen ändern</Link>

                      {review && (
                        <Link href="/kasse?schritt=zahlung">
                          Versand & Zahlung ändern
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* CUSTOMER DETAILS */}

              <section
                className="viero-checkout-customer"

                aria-label="Kundeninformationen"
              >
                <div className="viero-checkout-customer-icon">
                  <svg
                    width="27"

                    height="27"

                    viewBox="0 0 24 24"

                    fill="none"

                    stroke="currentColor"

                    strokeWidth="1.5"

                    strokeLinecap="round"

                    strokeLinejoin="round"

                    aria-hidden="true"
                  >
                    <circle cx="12" cy="8" r="4" />

                    <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                  </svg>
                </div>

                <div className="viero-checkout-customer-content">
                  <span className="viero-checkout-customer-eyebrow">
                    BESTELLUNG FÜR
                  </span>

                  <strong className="viero-checkout-customer-name">
                    {customer.firstName} {customer.lastName}
                  </strong>

                  <span className="viero-checkout-customer-email">
                    {customer.email}
                  </span>
                </div>
              </section>

              {/* ITEMS */}

              {/* ==========================================================
    ORDER PRODUCTS
    ========================================================== */}

              <section
                className="viero-checkout-products"
                aria-labelledby="viero-checkout-products-title"
              >
                <div className="viero-checkout-products-heading">
                  <h2 id="viero-checkout-products-title">Ihre Artikel</h2>

                  <span className="viero-checkout-products-count">
                    {cartQuantity} Artikel
                  </span>
                </div>

                <div className="viero-checkout-products-list">
                  {cart.lineItems.map((item) => (
                    <article className="viero-checkout-product" key={item.id}>
                      {/* PRODUCT VISUAL */}

                      <div className="viero-checkout-product-visual">
                        <CartImage
                          src={images.get(item.id)}
                          name={item.label}
                          sizes="(max-width: 640px) 90px, (max-width: 1100px) 110px, 150px"
                          fit="cover"
                        />
                      </div>

                      {/* PRODUCT INFORMATION */}

                      <div className="viero-checkout-product-info">
                        <span className="viero-checkout-product-brand">
                          VIERO
                        </span>

                        <h3>{item.label}</h3>

                        <span className="viero-checkout-product-quantity">
                          Menge: {item.quantity}
                        </span>
                      </div>

                      {/* PRODUCT PRICE */}

                      <strong className="viero-checkout-product-price">
                        {fmt(item.price?.totalPrice ?? 0)}
                      </strong>
                    </article>
                  ))}
                </div>

                <div className="viero-checkout-products-footer">
                  <Link href="/warenkorb" className="viero-checkout-edit-cart">
                    Warenkorb bearbeiten
                  </Link>
                </div>
              </section>
              <Suspense fallback={null}>
                <RecommendationSection placement="checkout" />
              </Suspense>
            </div>

            {/* ORDER SUMMARY */}
            {/* ==========================================
    ORDER SUMMARY
========================================== */}

            <aside
              className="viero-checkout-summary"
              aria-labelledby="checkout-summary-title"
            >
              <div className="viero-checkout-summary-inner">
                {/* HEADER */}

                <div className="viero-checkout-summary-heading">
                  <span className="viero-checkout-summary-eyebrow">
                    IHRE BESTELLUNG
                  </span>

                  <h2 id="checkout-summary-title">Bestellübersicht</h2>

                  <p className="viero-checkout-summary-count">
                    {cartQuantity} Artikel
                  </p>
                </div>

                {/* PRICE DETAILS */}

                <div className="viero-checkout-summary-prices">
                  <div className="viero-checkout-summary-row">
                    <span>Gesamt netto inkl. Versand</span>
                    <span>{fmt(cart.price.netPrice)}</span>
                  </div>

                  <div className="viero-checkout-summary-row">
                    <span>
                      Bereits enthaltener Versand{" "}
                      {cart.price.taxStatus === "gross"
                        ? "(brutto)"
                        : "(netto)"}
                    </span>
                    <span>{fmt(shippingTotal)}</span>
                  </div>

                  <div className="viero-checkout-summary-row">
                    <span>Enthaltene MwSt.</span>
                    <span>{fmt(taxTotal)}</span>
                  </div>
                </div>

                {/* TOTAL */}

                <div className="viero-checkout-summary-total">
                  <span>
                    Gesamtbetrag{" "}
                    {cart.price.taxStatus === "gross" ? "inkl. MwSt." : ""}
                  </span>

                  <strong>{fmt(cart.price.totalPrice)}</strong>
                </div>

                {/* CHECKOUT ACTION */}

                {!releasePolicy().writes && (
                  <p role="status">
                    Testmodus: Bestellungen können derzeit nicht abgeschlossen
                    werden.
                  </p>
                )}
                {review && (
                  <form
                    className="viero-checkout-submit purchase-controls"
                    action={releasePolicy().writes ? order : undefined}
                  >
                    <input
                      type="hidden"
                      name="total"
                      value={cart.price.totalPrice}
                    />

                    <label>
                      <input type="checkbox" name="terms" required /> Ich
                      akzeptiere die{" "}
                      <a
                        href="https://viero-deutschland.de/agb/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        AGB
                      </a>{" "}
                      und habe die{" "}
                      <a
                        href="https://viero-deutschland.de/Datenschutz/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Datenschutzhinweise
                      </a>{" "}
                      gelesen.
                    </label>
                    {releasePolicy().writes &&
                      !validOrderPrice(
                        cart,
                        !hasBusinessPrivileges(customer),
                      ) && (
                        <p role="alert">
                          Die Preisangaben sind unvollständig oder
                          widersprüchlich. Bitte prüfen Sie den Warenkorb.
                        </p>
                      )}
                    {releasePolicy().writes &&
                    validOrderPrice(cart, !hasBusinessPrivileges(customer)) ? (
                      <PaymentSubmit label="Zahlungspflichtig bestellen" />
                    ) : (
                      <button type="button" disabled>
                        Zahlungspflichtig bestellen
                      </button>
                    )}
                  </form>
                )}

                {/* SECURITY */}

                <div className="viero-checkout-summary-security">
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="5" y="10" width="14" height="11" rx="2" />

                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>

                  <span>Sicher und verschlüsselt bestellen</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
