import {
  registrationChannel,
  realPreviewRegistration,
} from "@/lib/shopware/registration-policy";
import { consumerGroupId } from "@/lib/shopware/account";
import Link from "next/link";
import { z } from "zod";
import { storeRequest } from "@/lib/shopware/client";
import { RegisterForm } from "@/components/account/register-form";
import styles from "@/components/account/registration.module.css";
export const metadata = { title: "Als Geschäftskunde registrieren" };
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ typ?: string; eingereicht?: string }>;
}) {
  const personal = (await searchParams).typ === "privat";
  const enabled =
    !!registrationChannel() &&
    (!personal || (!!consumerGroupId() && !realPreviewRegistration()));
  const status = (await searchParams).eingereicht;
  const submitted = status === "1" || status === "bestaetigen";
  const states =
    submitted || !enabled
      ? []
      : await storeRequest(
          "/country-state/21de0a5a49fe4edba4ec0447c347efa4",
          z.object({
            elements: z.array(z.object({ id: z.string(), name: z.string() })),
          }),
          { method: "GET" },
        )
          .then((r) => r.elements)
          .catch(() => []);
  return (
    <section className={styles.page}>
      <h1>
        {personal
          ? "Als Privatkunde registrieren"
          : "Als Geschäftskunde registrieren"}
      </h1>
      <p>
        <Link
          href={
            personal ? "/konto/registrieren" : "/konto/registrieren?typ=privat"
          }
        >
          {personal
            ? "Geschäftskundenkonto erstellen"
            : "Privatkunde? Hier registrieren"}
        </Link>
      </p>
      {!enabled ? (
        <p role="status">
          Die Registrierung ist derzeit deaktiviert. Bestehende Kunden können
          sich anmelden.
        </p>
      ) : status === "bestaetigen" ? (
        <p role="status">
          Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link in Ihrem
          Postfach.{" "}
          {!personal &&
            "Nach der Bestätigung können Sie regulär bestellen. Geschäftskonditionen gelten ab Freigabe."}
        </p>
      ) : submitted ? (
        <p role="status">
          Ihre Registrierung wurde übermittelt. Bitte prüfen Sie Ihr
          E-Mail-Postfach auf weitere Schritte zur Bestätigung.{" "}
          {!personal && "Wir prüfen Ihre Anfrage zur Freigabe."}
        </p>
      ) : (
        <>
          <p className={styles.intro}>
            {personal ? (
              "Für private Bestellungen benötigen Sie keine Firmenangaben."
            ) : (
              <>
                Für Maler, Architekten und Fachbetriebe. Unsere Angebote im
                Geschäftskundenbereich richten sich ausschließlich an
                Gewerbetreibende und Unternehmen im Sinne des § 14 BGB (B2B), in
                Ausübung ihrer gewerblichen bzw. selbständigen beruflichen
                Tätigkeit.
              </>
            )}
          </p>
          {realPreviewRegistration() && (
            <p role="status">
              Achtung: Dieser Test legt ein echtes Viero-Kundenkonto in Shopware
              an und kann E-Mails auslösen. Verwenden Sie nur die freigegebene
              Testadresse.
            </p>
          )}
          <RegisterForm
            key={String(personal)}
            personal={personal}
            states={states}
          />
        </>
      )}
      <p>
        <Link href="/konto/anmelden">Bereits registriert? Hier anmelden</Link>
      </p>
    </section>
  );
}
