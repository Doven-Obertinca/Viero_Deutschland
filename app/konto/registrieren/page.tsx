import Link from "next/link";
import { z } from "zod";
import { storeRequest } from "@/lib/shopware/client";
import { RegisterForm } from "@/components/account/register-form";
import styles from "@/components/account/registration.module.css";
export const metadata = { title: "Als Geschäftskunde registrieren" };
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ eingereicht?: string }>;
}) {
  const submitted = (await searchParams).eingereicht === "1";
  const states = submitted
    ? []
    : await storeRequest(
        "/country-state/21de0a5a49fe4edba4ec0447c347efa4",
        z.object({
          elements: z.array(z.object({ id: z.string(), name: z.string() })),
        }),
        { body: { limit: 100 } },
      )
        .then((r) => r.elements)
        .catch(() => []);
  return (
    <section className={styles.page}>
      <h1>Als Geschäftskunde registrieren</h1>
      {submitted ? (
        <p role="status">
          Ihre Registrierung wurde übermittelt. Bitte prüfen Sie Ihr
          E-Mail-Postfach auf weitere Schritte zur Bestätigung und Freigabe
          Ihres Geschäftskontos.
        </p>
      ) : (
        <>
          <p className={styles.intro}>
            Unsere Angebote im Geschäftskundenbereich richten sich
            ausschließlich an Gewerbetreibende und Unternehmen im Sinne des § 14
            BGB (B2B), in Ausübung ihrer gewerblichen bzw. selbständigen
            beruflichen Tätigkeit.
          </p>
          <RegisterForm states={states} />
        </>
      )}
      <p>
        <Link href="/konto/anmelden">Bereits registriert? Hier anmelden</Link>
      </p>
    </section>
  );
}
