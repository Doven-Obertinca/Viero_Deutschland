import "server-only";
import { guestGroupId } from "./guest";
import { registrationStorefrontOrigin } from "./config";
import {
  registrationChannel,
  realPreviewRegistration,
} from "./registration-policy";
import { businessGroupId, consumerGroupId } from "./account";
import {
  readSessionToken,
  saveSessionToken,
  validContextToken,
} from "./session";
import { z } from "zod";
import { storeRequest, ShopwareError } from "./client";

const field = z.string().trim().min(1).max(255);
const registration = z.object({
  company: field,
  firstName: field,
  lastName: field,
  email: z.string().trim().pipe(z.email().max(254)),
  password: z.string().min(8).max(4096),
  billingStreet: field,
  billingZip: field,
  billingCity: field,
  billingCountry: z.literal("21de0a5a49fe4edba4ec0447c347efa4"),
  billingState: z
    .string()
    .regex(/^(?:[a-f0-9]{32})?$/)
    .optional(),
  vatId: z.string().trim().max(32).optional(),
  privacy: z.literal("on"),
});

export async function registerCustomer(
  form: FormData,
  session = { read: readSessionToken, save: saveSessionToken },
  guest = false,
) {
  if (!registrationChannel())
    return "In dieser Vorschau ist die Registrierung deaktiviert. Es wurde kein Konto angelegt.";
  if (guest && !guestGroupId())
    return "Im Testmodus ist die Gastbestellung deaktiviert.";
  const privateAccount = guest || form.get("accountType") === "private";
  if (
    !guest &&
    privateAccount &&
    (!consumerGroupId() || realPreviewRegistration())
  )
    return "Die Registrierung für Privatkunden ist derzeit deaktiviert.";
  const parsed = registration
    .extend({
      password: guest ? z.undefined() : registration.shape.password,
      company: privateAccount ? field.optional() : field,
    })
    .safeParse({
      ...Object.fromEntries(form),
      ...(guest ? { password: undefined } : {}),
      ...(privateAccount ? { company: undefined, vatId: undefined } : {}),
    });
  if (!parsed.success) {
    switch (parsed.error.issues[0]?.path[0]) {
      case "email":
        return "Bitte geben Sie eine gültige E-Mail-Adresse ein.";
      case "password":
        return "Das Passwort muss zwischen 8 und 4096 Zeichen lang sein.";
      case "privacy":
        return "Bitte bestätigen Sie die Datenschutzbestimmungen und AGB.";
      case "billingCountry":
        return "Bitte wählen Sie Deutschland als Rechnungsland.";
      default:
        return "Bitte prüfen Sie die Pflichtfelder und Ihre Rechnungsadresse.";
    }
  }
  const {
    company,
    firstName,
    lastName,
    email,
    password,
    billingStreet: street,
    billingZip: zipcode,
    billingCity: city,
    billingCountry: countryId,
    billingState: countryStateId,
    vatId,
  } = parsed.data;
  const shipping = form.has("differentShippingAddress")
    ? z
        .object({
          shippingFirst: field,
          shippingLast: field,
          shippingCompany: z.string().trim().max(255).optional(),
          shippingStreet: field,
          shippingZip: field,
          shippingCity: field,
          shippingCountry: z.literal("21de0a5a49fe4edba4ec0447c347efa4"),
          shippingState: z
            .string()
            .regex(/^(?:[a-f0-9]{32})?$/)
            .optional(),
        })
        .safeParse(Object.fromEntries(form))
    : null;
  if (shipping && !shipping.success)
    return "Bitte vervollständigen Sie Ihre Lieferadresse.";
  const delivery = shipping?.data;
  let token: string | undefined;
  let customer;
  try {
    const contextToken = await session.read();
    // Sales-channel defaults from Viero's business registration form.
    customer = await storeRequest(
      "/account/register",
      z.object({
        id: z.string().min(1),
        active: z.boolean().optional(),
        doubleOptInRegistration: z.boolean().nullish(),
      }),
      {
        contextToken,
        onContextToken(value) {
          token = value;
        },
        body: {
          ...(privateAccount
            ? { accountType: "private" }
            : { requestedGroupId: businessGroupId, accountType: "business" }),
          salutationId: "8d43c89f7bed473ca0e5a2f25860f1ba",

          guest,
          company,
          firstName,
          lastName,
          email,
          password,
          billingAddress: {
            salutationId: "8d43c89f7bed473ca0e5a2f25860f1ba",
            firstName,
            lastName,
            company,
            street,
            zipcode,
            city,
            countryId,
            ...(countryStateId ? { countryStateId } : {}),
          },
          ...(delivery
            ? {
                shippingAddress: {
                  salutationId: "8d43c89f7bed473ca0e5a2f25860f1ba",
                  firstName: delivery.shippingFirst,
                  lastName: delivery.shippingLast,
                  company: guest
                    ? undefined
                    : delivery.shippingCompany || company,
                  street: delivery.shippingStreet,
                  zipcode: delivery.shippingZip,
                  city: delivery.shippingCity,
                  countryId: delivery.shippingCountry,
                  ...(delivery.shippingState
                    ? { countryStateId: delivery.shippingState }
                    : {}),
                },
              }
            : {}),
          ...(vatId ? { vatIds: [vatId] } : {}),
          acceptedDataProtection: true,
          storefrontUrl: registrationStorefrontOrigin(),
        },
      },
    );
  } catch (error) {
    if (error instanceof ShopwareError) {
      if (error.registrationIssue === "testEmail")
        return "Bitte verwenden Sie die für diesen Test freigegebene E-Mail-Adresse.";
      if (error.registrationIssue === "duplicate")
        return "Diese E-Mail-Adresse wird bereits verwendet. Bitte melden Sie sich an oder setzen Sie Ihr Passwort zurück.";
      if (error.registrationIssue === "password")
        return "Bitte wählen Sie ein anderes Passwort mit mindestens 8 Zeichen.";
      if (error.registrationIssue === "address")
        return "Bitte prüfen Sie Straße, Postleitzahl, Ort und Bundesland.";
      if (error.registrationIssue === "email")
        return "Bitte prüfen Sie Ihre E-Mail-Adresse.";
      if (error.code === "REJECTED")
        return "Bitte prüfen Sie Ihre Firmen- und Adressangaben.";
      if (
        error.code === "CONFIGURATION" ||
        error.code === "CREDENTIALS" ||
        (error instanceof Error && error.message === "CONFIGURATION")
      )
        return "Die Registrierung ist derzeit nicht verfügbar. Bitte kontaktieren Sie uns.";
    }
    return "Die Registrierung konnte nicht bestätigt werden. Bitte prüfen Sie Ihr Postfach, bevor Sie es erneut versuchen.";
  }
  if (customer.doubleOptInRegistration) return "confirm";
  if (customer.active !== false && token && validContextToken(token)) {
    try {
      const authenticated = await storeRequest(
        "/account/customer",
        z.object({
          id: z.string(),
          guest: z.literal(guest),
          active: z.boolean().optional(),
          groupId: z.string().optional(),
          accountType: z.string().optional(),
          requestedGroupId: z.string().nullish(),
        }),
        { contextToken: token },
      );
      if (
        authenticated.id === customer.id &&
        authenticated.active !== false &&
        (!privateAccount ||
          (authenticated.accountType === "private" &&
            authenticated.groupId ===
              (guest ? guestGroupId() : consumerGroupId()) &&
            !authenticated.requestedGroupId))
      ) {
        await session.save(token);
        return "authenticated";
      }
    } catch {
      /* Registration succeeded. Do not retry it when session verification fails. */
    }
  }
  return "submitted";
}
