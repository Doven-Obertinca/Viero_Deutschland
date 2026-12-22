"use client";
import { useActionState, useState } from "react";
import { startGuest } from "@/app/kasse/settings";
import { registerBusiness } from "@/app/konto/registrieren/actions";
import styles from "./registration.module.css";
const country = "21de0a5a49fe4edba4ec0447c347efa4";
type State = { id: string; name: string };
function Field({
  name,
  label,
  required = true,
  type = "text",
  autoComplete,
}: {
  name: string;
  label: string;
  required?: boolean;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label>
      {label}
      {required ? "*" : ""}
      <input
        {...{ name, type, required, autoComplete }}
        maxLength={
          type === "password"
            ? 4096
            : name === "vatId"
              ? 32
              : type === "email"
                ? 254
                : 255
        }
        minLength={type === "password" ? 8 : undefined}
      />
    </label>
  );
}
function Address({
  shipping = false,
  personal = false,
  states,
}: {
  shipping?: boolean;
  personal?: boolean;
  states: State[];
}) {
  const prefix = shipping ? "shipping" : "billing";
  return (
    <fieldset>
      <legend>{shipping ? "Abweichende Lieferadresse" : "Ihre Adresse"}</legend>
      <div className={styles.grid}>
        {shipping && (
          <>
            <Field name="shippingFirst" label="Vorname" />
            <Field name="shippingLast" label="Nachname" />
            {!personal && (
              <Field name="shippingCompany" label="Firma" required={false} />
            )}
          </>
        )}
        <Field
          name={prefix + "Street"}
          label="Straße und Hausnummer"
          autoComplete={prefix + " street-address"}
        />
        <Field
          name={prefix + "Zip"}
          label="PLZ"
          autoComplete={prefix + " postal-code"}
        />
        <Field
          name={prefix + "City"}
          label="Ort"
          autoComplete={prefix + " address-level2"}
        />
        <label>
          Land*
          <select
            name={prefix + "Country"}
            required
            defaultValue={shipping ? "" : country}
          >
            {shipping && <option value="">Land auswählen …</option>}
            <option value={country}>Deutschland</option>
          </select>
        </label>
        {states.length > 0 && (
          <label>
            Bundesland
            <select name={prefix + "State"}>
              <option value="">Bundesland auswählen …</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </fieldset>
  );
}
export function RegisterForm({
  states,
  personal,
  guest = false,
  disabled = false,
}: {
  states: State[];
  personal: boolean;
  guest?: boolean;
  disabled?: boolean;
}) {
  const [error, action, pending] = useActionState(
      guest ? startGuest : registerBusiness,
      "",
    ),
    [shipping, setShipping] = useState(false);
  return (
    <form action={action}>
      <input
        type="hidden"
        name="accountType"
        value={personal ? "private" : "business"}
      />
      <fieldset>
        <legend>Persönliche Informationen</legend>
        <div className={styles.grid}>
          <Field name="firstName" label="Vorname" autoComplete="given-name" />
          <Field name="lastName" label="Nachname" autoComplete="family-name" />
          {!personal && (
            <>
              <Field name="company" label="Firma" autoComplete="organization" />
              <Field name="vatId" label="Umsatzsteuer-ID" required={false} />
            </>
          )}
          <Field
            name="email"
            label="E-Mail-Adresse"
            type="email"
            autoComplete="email"
          />
          {!guest && (
            <Field
              name="password"
              label="Passwort"
              type="password"
              autoComplete="new-password"
            />
          )}
        </div>
        {!guest && (
          <small>Das Passwort muss mindestens 8 Zeichen lang sein.</small>
        )}
      </fieldset>
      <Address states={states} />
      <label className={styles.check}>
        <input
          name="differentShippingAddress"
          type="checkbox"
          checked={shipping}
          onChange={(e) => setShipping(e.target.checked)}
        />
        Lieferadresse weicht von Rechnungsadresse ab.
      </label>
      {shipping && <Address shipping personal={personal} states={states} />}
      <fieldset>
        <legend>Datenschutz</legend>
        <label className={styles.check}>
          <input type="checkbox" name="privacy" required />
          <span>
            Ich habe die{" "}
            <a
              href="https://viero-deutschland.de/Datenschutz/"
              target="_blank"
              rel="noreferrer"
            >
              Datenschutzbestimmungen
            </a>{" "}
            zur Kenntnis genommen und die{" "}
            <a
              href="https://viero-deutschland.de/agb/"
              target="_blank"
              rel="noreferrer"
            >
              AGB
            </a>{" "}
            gelesen und bin mit ihnen einverstanden.*
          </span>
        </label>
      </fieldset>
      <p>Die mit einem Stern (*) markierten Felder sind Pflichtfelder.</p>
      {error && <p role="alert">{error}</p>}
      <button disabled={pending || disabled}>
        {pending
          ? "Wird gesendet …"
          : guest
            ? "Weiter zur Kasse"
            : personal
              ? "Privatkonto erstellen"
              : "Geschäftskundenkonto erstellen"}
      </button>
    </form>
  );
}
