import { Suspense } from "react";
import { RecommendationSection } from "@/components/recommendations/recommendation-section";
import { cartImages } from "@/lib/shopware/cart-images";
import { CartImage } from "@/components/product/cart-image";
import { availableMethods } from "@/lib/shopware/checkout";
import Link from "next/link";
import { getCart, money } from "@/lib/shopware/cart";
import { getContext } from "@/lib/shopware/context";
import { MiniCartQuantity } from "@/components/layout/mini-cart-quantity";
export default async function Cart({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string; hinweis?: string }>;
}) {
  const cart = await getCart(),
    currency = cart ? (await getContext()).currency.isoCode : "EUR";
  const images = await cartImages(cart?.lineItems ?? []);
  const payments = cart?.lineItems.length
    ? await availableMethods("payment").catch(() => null)
    : [];
  return (
    <section className="commerce-page">
      <h1>Warenkorb</h1>
      {(await searchParams).fehler && (
        <p role="alert">
          {(await searchParams).hinweis?.slice(0, 500) ||
            "Der Warenkorb konnte nicht aktualisiert werden."}
        </p>
      )}
      {cart?.lineItems.length ? (
        <div className="order-layout">
          <div>
            {cart.lineItems.map((item) => (
              <div className="cart-row" key={item.id}>
                <div className="cart-product-visual">
                  <CartImage
                    src={images.get(item.id)}
                    name={item.label}
                    sizes="90px"
                    fit="cover"
                  />
                </div>
                <strong>{item.label}</strong>
                <MiniCartQuantity
                  id={item.id}
                  label={item.label}
                  quantity={item.quantity}
                  limits={item.quantityInformation}
                  stackable={item.stackable}
                  removable={item.removable}
                />
                <span>{money(item.price?.totalPrice ?? 0, currency)}</span>
              </div>
            ))}
          </div>
          <aside className="order-summary">
            <h2>Bestellübersicht</h2>
            <p>
              <strong>Verfügbare Zahlungsarten</strong>
              <br />
              {payments === null
                ? "Derzeit nicht abrufbar."
                : payments
                    .map((m) => m.translated?.name || m.name)
                    .join(", ") ||
                  "Für diesen Warenkorb ist keine Zahlungsart verfügbar."}
            </p>
            <p className="order-total">
              {cart.price.taxStatus === "gross"
                ? "Artikel inkl. MwSt."
                : cart.price.taxStatus === "net"
                  ? "Artikel zzgl. MwSt."
                  : cart.price.taxStatus === "tax-free"
                    ? "Steuerfrei"
                    : ""}
              {cart.deliveries.map((d, i) => (
                <span key={i}>
                  {" "}
                  Enthaltener Versand{" "}
                  {money(d.shippingCosts.totalPrice, currency)}
                </span>
              ))}{" "}
              Gesamt <strong>{money(cart.price.totalPrice, currency)}</strong>
            </p>
            <Link className="commerce-link" href="/kasse">
              Zur Kasse
            </Link>
          </aside>
        </div>
      ) : (
        <div className="commerce-empty">
          <div>
            <h2>Ihr Warenkorb ist leer.</h2>
            <Link className="commerce-link" href="/produkte">
              Kollektion entdecken
            </Link>
          </div>
        </div>
      )}{" "}
      {Boolean(cart?.lineItems.length) && (
        <Suspense fallback={null}>
          <RecommendationSection placement="cart" />
        </Suspense>
      )}
      {Boolean(cart?.lineItems.length) && (
        <Link href="/produkte">Weiter einkaufen</Link>
      )}
    </section>
  );
}
