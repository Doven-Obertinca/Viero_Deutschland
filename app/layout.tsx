import { JsonLd } from "@/components/seo/json-ld";
import { organizationSchema } from "@/lib/seo/structured-data";
import { CartMutationProvider } from "@/components/layout/mini-cart-quantity";
import type { Metadata, Viewport } from "next";
import {
  Syne,
  Space_Grotesk,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from "next/font/google";

const heroFont = Syne({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-syne",
  display: "swap",
});
const headingFont = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});
const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jakarta",
  display: "swap",
});
const technicalFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-jetbrains",
  display: "swap",
});

import { Header } from "@/components/layout/header";
import { ArrivalIntro } from "@/components/layout/arrival-intro";
import { Footer } from "@/components/layout/footer";
import { siteUrl } from "@/lib/seo";

import "./globals.css";
import { releasePolicy } from "@/lib/release";

const SITE_NAME = "Viero Deutschland";

const SITE_DESCRIPTION =
  "Entdecken Sie exklusive italienische Designoberflächen von Viero. Hochwertige dekorative Wandbeschichtungen, edle Spachteltechniken und außergewöhnliche Oberflächen für anspruchsvolle Architektur.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),

  applicationName: SITE_NAME,

  title: {
    default: "Viero Deutschland | Exklusive italienische Designoberflächen",
    template: "%s | Viero Deutschland",
  },

  description: SITE_DESCRIPTION,

  robots: {
    index: true,
    follow: true,

    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  openGraph: {
    type: "website",
    locale: "de_DE",
    siteName: SITE_NAME,
    title: "Viero Deutschland | Exklusive italienische Designoberflächen",
    description: SITE_DESCRIPTION,
  },

  twitter: {
    card: "summary_large_image",
    title: "Viero Deutschland | Exklusive italienische Designoberflächen",
    description: SITE_DESCRIPTION,
  },

  category: "architecture",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${heroFont.variable} ${headingFont.variable} ${bodyFont.variable} ${technicalFont.variable}`}
    >
      <body suppressHydrationWarning>
        <JsonLd data={organizationSchema()} />
        <ArrivalIntro />

        <div className="shop-background" aria-hidden="true" />

        <a className="skip-link" href="#main">
          Zum Inhalt
        </a>

        <CartMutationProvider>
          {releasePolicy().preview && (
            <aside className="preview-notice" aria-label="Vorschau">
              {releasePolicy().writes
                ? "Testumgebung · Nur Testbestellungen und Testanfragen."
                : "Private Vorschau · Bestellungen und Anfragen sind noch nicht freigeschaltet."}
            </aside>
          )}
          <Header />

          <main id="main">{children}</main>

          <Footer />
        </CartMutationProvider>
      </body>
    </html>
  );
}
