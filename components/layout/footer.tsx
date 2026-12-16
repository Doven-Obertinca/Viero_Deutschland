import Link from "next/link";
import Image from "next/image";
import { projectChoices } from "@/lib/catalog/project-choices";
import { cookies } from "next/headers";
import { CONSENT_COOKIE } from "@/lib/content/consent-policy";
import { SocialIcon } from "./social-icon";
import { BrandLogo } from "./brand-logo";
import { getFooterContent, getFooterPriceNotice } from "@/lib/content/footer";
import { getCookieConfiguration } from "@/lib/content/cookies";
import { CookieConsent } from "@/components/consent/cookie-consent";
import { CmsRichText } from "@/components/content/cms-rich-text";
import styles from "./footer.module.css";
export async function Footer() {
  const [content, config, cookieStore, priceNotice] = await Promise.all([
    getFooterContent(),
    getCookieConfiguration(),
    cookies(),
    getFooterPriceNotice(),
  ]);
  return (
    <footer
      id="site-footer"
      className={styles.footer}
      aria-label="VIERO Seiteninformationen"
    >
      <aside className={styles.rail} aria-label="VIERO Schnellzugriff">
        <Link
          href="/"
          className={styles.railLogo}
          aria-label="VIERO Deutschland Startseite"
        >
          <BrandLogo />
        </Link>
        <nav aria-label="Schnellzugriff">
          <Link href="/produkte">Kollektion</Link>
          <Link href="/raumvisualisierer">Raumstudio</Link>
          <Link href="/akademie">Akademie</Link>
          <Link href="/showroom">Showroom</Link>
          <Link href="/kontakt">Kontakt</Link>
        </nav>
        <div className={styles.railActions}>
          <Link href="/konto">Mein Konto</Link>
          <Link href="/warenkorb">Warenkorb</Link>
        </div>
      </aside>
      <div className={styles.content}>
        <div className={styles.banner}>
          <Image
            src="/brand/material-culture/gesture.webp"
            alt="Pinsel bei der Verarbeitung einer dekorativen Viero Oberfläche"
            fill
            sizes="(max-width: 760px) 100vw, 90vw"
          />
          <div className={styles.bannerActions}>
            <Link href="/produkte">Kollektion entdecken</Link>
            <Link href="/showroom#beratung">Beratung anfragen</Link>
          </div>
        </div>
        <div className={styles.surface}>
          <div className={styles.main}>
            <div className={styles.brand}>
              <h2 className={styles.statement}>
                MATERIAL.
                <br />
                EMOTION.
                <br />
                VIERO.
              </h2>
              <div className={styles.contact}>
                {content.contactIntro && <p>{content.contactIntro}</p>}
                {content.email && (
                  <a href={`mailto:${content.email}`}>{content.email}</a>
                )}
                {content.phone && (
                  <a href={`tel:${content.phone.replace(/[^\d+]/g, "")}`}>
                    {content.phone}
                  </a>
                )}
                <Link href="/showroom">Showroom erleben</Link>
              </div>
            </div>
            <nav
              className={styles.navigation}
              aria-labelledby="footer-discover"
            >
              <h2 id="footer-discover">Entdecken</h2>
              <ul>
                {[
                  ["/", "Startseite"],
                  ["/produkte", "Produkte"],
                  ["/raumvisualisierer", "Raumvisualisierer"],
                  ["/toenung", "Tönung"],
                  ["/akademie", "Akademie"],
                  ["/showroom", "Showroom"],
                  ["/ueber-uns", "Viero Geschichte"],
                  ["/#inspiration", "Inspiration"],
                  ["/kontakt", "Kontakt"],
                ].map(([href, title]) => (
                  <li key={href}>
                    <Link href={href}>{title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav
              className={styles.navigation}
              aria-labelledby="footer-applications"
            >
              <h2 id="footer-applications">Flächen & Räume</h2>
              <ul>
                {projectChoices
                  .filter((choice) => choice.key !== "zimmer")
                  .map((choice) => (
                    <li key={choice.key}>
                      <Link
                        href={`/produkte?bereich=${choice.key}#catalog-products`}
                      >
                        {choice.label}
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
            {content.groups.map((group) => (
              <nav
                key={group.id}
                aria-labelledby={`footer-${group.id}`}
                className={styles.navigation}
              >
                <h2 id={`footer-${group.id}`}>{group.title}</h2>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.id}>
                      <Link href={link.href} prefetch={false}>
                        {link.href === "/ueber-uns"
                          ? "Viero Geschichte"
                          : link.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <div className={styles.brandBar}>
            <Link
              href="/"
              className={styles.logo}
              aria-label="VIERO Deutschland Startseite"
            >
              <BrandLogo />
            </Link>
            {content.social.length > 0 && (
              <div className={styles.social}>
                <h2>{content.socialTitle || "Social Media"}</h2>
                {content.socialText && <p>{content.socialText}</p>}
                <ul>
                  {content.social.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        aria-label={
                          link.href === "/ueber-uns"
                            ? "Viero Geschichte"
                            : link.title
                        }
                        title={
                          link.href === "/ueber-uns"
                            ? "Viero Geschichte"
                            : link.title
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <SocialIcon
                          name={
                            link.href === "/ueber-uns"
                              ? "Viero Geschichte"
                              : link.title
                          }
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {priceNotice && (
            <div className={styles.priceNotice}>
              <CmsRichText
                html={priceNotice}
                origin={content.origin}
                links={content.groups.flatMap((group) => group.links)}
              />
            </div>
          )}
          <div className={styles.utilities}>
            <span>
              © {new Date().getFullYear()} {content.brand} / DEUTSCHLAND
            </span>
            <CookieConsent
              config={config}
              initialCookie={cookieStore.get(CONSENT_COOKIE)?.value}
              privacyHref={content.privacy?.href}
            />
            <a href="#main">Zurück zum Inhalt</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
