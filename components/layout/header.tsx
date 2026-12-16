import { Suspense } from "react";
import { RecommendationSection } from "@/components/recommendations/recommendation-section";
import { cartImages } from "@/lib/shopware/cart-images";
import { CartImage } from "@/components/product/cart-image";
import { MiniCartQuantity } from "./mini-cart-quantity";
import { MiniCart } from "./mini-cart";

import {
  contactCategoryId,
  contactPath,
  inspirationCategoryId,
  inspirationPath,
} from "@/lib/content/contact-route";

import { academyCategoryId, academyPath } from "@/lib/content/academy-route";

import { aboutCategoryId, aboutPath } from "@/lib/content/about-route";

import { getFooterContent } from "@/lib/content/footer";
import { StickyHeader } from "./sticky-header";
import { BrandLogo } from "./brand-logo";

import { AccountNavigation } from "@/components/account/account-navigation";

import { getCustomer } from "@/lib/shopware/account";
import { getCart, money } from "@/lib/shopware/cart";
import { getContext } from "@/lib/shopware/context";
import { getNavigation } from "@/lib/shopware/navigation";

import { HamburgerNavigation } from "./hamburger-navigation";

import { showroomCategoryId } from "@/lib/home/showroom";
import { visualizerPath } from "@/lib/visualizer/model";

import Link from "next/link";

/* ==========================================
   SHOPWARE CART HELPERS
========================================== */

type CartItemPayload = { options?: unknown };

function getCartItemOptions(
  payload: unknown,
): Array<{ label: string; value: string }> {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const options = (payload as CartItemPayload).options;

  if (!Array.isArray(options)) {
    return [];
  }

  return options.flatMap((option) => {
    if (!option || typeof option !== "object") {
      return [];
    }

    const data = option as Record<string, unknown>;

    const label =
      typeof data.group === "string"
        ? data.group
        : typeof data.groupName === "string"
          ? data.groupName
          : null;

    const value =
      typeof data.option === "string"
        ? data.option
        : typeof data.optionName === "string"
          ? data.optionName
          : null;

    if (!label || !value) {
      return [];
    }

    return [{ label, value }];
  });
}

/* ==========================================
   HEADER
========================================== */

export async function Header() {
  const [categories, context, customer, footer, cart] = await Promise.all([
    getNavigation().catch(() => []),
    getContext().catch(() => null),
    getCustomer().catch(() => null),
    getFooterContent(),
    getCart().catch(() => undefined),
  ]);

  const currency = context?.currency.isoCode || "EUR";

  const cartItems = cart?.lineItems ?? [];
  const images = await cartImages(cartItems);

  const cartQuantity = cartItems.reduce(
    (total, item) => total + item.quantity,
    0,
  );

  const hasCartItems = cartItems.length > 0;

  /* ==========================================
     NAVIGATION
  ========================================== */

  const pageLinks = new Map([
    [aboutCategoryId, aboutPath],
    [academyCategoryId, academyPath],
    [contactCategoryId, contactPath],
    [inspirationCategoryId, inspirationPath],
  ]);

  const items = categories
    .filter(
      (category) =>
        category.id !== context?.salesChannel.footerCategoryId &&
        category.visible !== false,
    )
    .map((category) => {
      const categoryName =
        category.translated?.name || category.name || "Kategorie";

      const normalizedName = categoryName.trim().toLocaleLowerCase("de");

      const href =
        pageLinks.get(category.id) ??
        (normalizedName === "produkte"
          ? "/produkte"
          : category.id === "01916a06b51071a7affd12d4b056dc15" ||
              /tönung|toenung/i.test(categoryName)
            ? "/toenung"
            : category.id ===
                (process.env.SHOPWARE_SHOWROOM_CATEGORY_ID ||
                  showroomCategoryId)
              ? "/showroom"
              : `/kategorie/${category.id}`);

      return {
        id: category.id,
        name: href === aboutPath ? "Viero Geschichte" : categoryName,
        href,
      };
    });

  if (!items.some((item) => item.href === "/produkte")) {
    items.unshift({
      id: "products",
      name: "Produkte",
      href: "/produkte",
    });
  }

  if (!items.some((item) => item.href === "/toenung")) {
    items.push({
      id: "tinting",
      name: "Tönungs-Service",
      href: "/toenung",
    });
  }

  if (!items.some((item) => item.href === aboutPath)) {
    items.push({
      id: aboutCategoryId,
      name: "Viero Geschichte",
      href: aboutPath,
    });
  }

  if (!items.some((item) => item.href === academyPath)) {
    items.push({
      id: academyCategoryId,
      name: "Akademie",
      href: academyPath,
    });
  }

  if (!items.some((item) => item.href === inspirationPath)) {
    items.push({
      id: inspirationCategoryId,
      name: "Inspiration",
      href: inspirationPath,
    });
  }

  if (!items.some((item) => item.href === contactPath)) {
    items.push({
      id: contactCategoryId,
      name: "Kontakt",
      href: contactPath,
    });
  }

  items.push({
    id: "visualizer",
    name: "Raumvisualisierer",
    href: visualizerPath,
  });

  /* ==========================================
     RENDER
  ========================================== */

  return (
    <StickyHeader>
      {/* BRAND LOGO */}

      <Link
        href="/"
        aria-label="Viero Deutschland Startseite"
        className="wordmark"
      >
        <BrandLogo />
      </Link>

      <div className="header-menu">
        <HamburgerNavigation items={items} social={footer.social} />
      </div>

      {/* HEADER ACTIONS */}

      <div className="header-actions">
        <span id="header-product-search" style={{ display: "contents" }} />

        {/* ======================================
            MINI CART
        ====================================== */}

        <MiniCart>
          {/* CART TRIGGER */}

          <summary>
            <svg
              aria-hidden="true"
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M4 8h16l-1 13H5L4 8Z M8 9V6a4 4 0 0 1 8 0v3" />
            </svg>

            {cartQuantity > 0 && (
              <span className="mini-cart-count">{cartQuantity}</span>
            )}
          </summary>

          {/* CART CONTENT */}

          <div className="mini-cart-content">
            <div className="mini-cart-scroll">
              {hasCartItems ? (
                <>
                  {/* PRODUCT COUNT */}

                  <div className="mini-cart-section-heading">
                    <span>
                      {cartQuantity}{" "}
                      {cartQuantity === 1 ? "Artikel" : "Artikel"}
                    </span>
                  </div>

                  {/* PRODUCTS */}

                  <div className="mini-cart-items">
                    {cartItems.map((item) => {
                      const imageUrl = images.get(item.id);

                      const options = getCartItemOptions(item.payload);

                      return (
                        <article className="mini-cart-item" key={item.id}>
                          {/* PRODUCT IMAGE */}

                          <div className="mini-cart-item-visual">
                            <CartImage
                              src={imageUrl}
                              name={item.label}
                              sizes="90px"
                              fit="cover"
                            />
                          </div>

                          {/* PRODUCT INFORMATION */}

                          <div className="mini-cart-item-details">
                            <h3>{item.label}</h3>

                            {/* PRODUCT VARIANTS */}

                            {options.length > 0 && (
                              <div className="mini-cart-product-options">
                                {options.map((option, index) => (
                                  <span key={`${option.label}-${index}`}>
                                    {option.label}: {option.value}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* QUANTITY */}

                            <MiniCartQuantity
                              id={item.id}
                              label={item.label}
                              quantity={item.quantity}
                              limits={item.quantityInformation}
                              stackable={item.stackable}
                              removable={item.removable}
                            />
                          </div>

                          {/* PRODUCT PRICE */}

                          <strong className="mini-cart-item-price">
                            {money(item.price?.totalPrice ?? 0, currency)}
                          </strong>
                        </article>
                      );
                    })}
                  </div>

                  {/* DISCOVERY SECTION */}

                  <Suspense fallback={null}>
                    <RecommendationSection placement="mini" />
                  </Suspense>
                </>
              ) : (
                /* EMPTY CART */

                <div className="mini-cart-empty">
                  <span className="mini-cart-empty-icon">
                    <svg
                      width="42"
                      height="42"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                      aria-hidden="true"
                    >
                      <path d="M4 8h16l-1 13H5L4 8Z M8 9V6a4 4 0 0 1 8 0v3" />
                    </svg>
                  </span>

                  <h3>
                    {cart === undefined
                      ? "Warenkorb nicht erreichbar"
                      : "Dein Warenkorb ist leer."}
                  </h3>

                  <p>
                    {cart === undefined
                      ? "Bitte versuche es später erneut."
                      : "Entdecke unsere exklusiven italienischen Designoberflächen."}
                  </p>

                  <Link className="mini-cart-primary" href="/produkte">
                    Kollektion entdecken
                  </Link>
                </div>
              )}
            </div>

            {/* ======================================
                CHECKOUT FOOTER
            ====================================== */}

            {hasCartItems && cart && (
              <footer className="mini-cart-footer">
                {/* TOTAL */}

                <div className="mini-cart-total">
                  <span>Gesamt</span>

                  <strong>{money(cart.price.totalPrice, currency)}</strong>
                </div>

                <p className="mini-cart-tax-note">
                  Gesamtbetrag gemäß Warenkorb
                </p>

                {/* CHECKOUT BUTTON */}

                <Link className="mini-cart-primary" href="/kasse">
                  Zur Kasse
                </Link>

                {/* FULL CART */}

                <Link className="mini-cart-secondary" href="/warenkorb">
                  Warenkorb ansehen
                </Link>

                {/* SECURITY */}

                <div className="mini-cart-security">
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

                  <span>Sicherer Checkout</span>
                </div>
              </footer>
            )}
          </div>
        </MiniCart>

        {/* ACCOUNT */}

        <AccountNavigation signedIn={!!customer} />
      </div>
    </StickyHeader>
  );
}
