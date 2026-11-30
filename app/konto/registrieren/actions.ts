"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { storeRequest, ShopwareError } from "@/lib/shopware/client";

const field = z.string().trim().min(1).max(255);
const registration = z.object({
  company: field,
  firstName: field,
  lastName: field,
  email: z.email().max(254),
  password: z.string().min(8).max(4096),
  billingStreet: field,
  billingZip: field,
  billingCity: field,
  billingCountry: z.literal("21de0a5a49fe4edba4ec0447c347efa4"),
  billingState: z
    .string()
    .regex(/^(?:[a-f0-9]{32})?$/)
    .optional(),
  vatId: z.string().trim().max(32),
  privacy: z.literal("on"),
});

export async function registerBusiness(_: string, form: FormData) {
  const parsed = registration.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return "Bitte prüfen Sie Ihre Angaben und bestätigen Sie den Datenschutz.";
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
          shippingCompany: z.string().max(255),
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
  try {
    // Sales-channel defaults from Viero's business registration form.
    await storeRequest("/account/register", z.object({ id: z.string() }), {
      body: {
        requestedGroupId: "01910c9a7541773c8463c17cc8893e9c",
        salutationId: "8d43c89f7bed473ca0e5a2f25860f1ba",
        accountType: "business",
        guest: false,
        company,
        firstName,
        lastName,
        email,
        password,
        billingAddress: {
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
                company: delivery.shippingCompany,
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
        storefrontUrl: "https://viero-deutschland.de",
      },
    });
  } catch (error) {
    return error instanceof ShopwareError && error.code === "REJECTED"
      ? "Shopware konnte diese Angaben nicht annehmen. Bitte prüfen Sie Ihre Daten. Bei bestehendem Konto melden Sie sich an."
      : "Die Registrierung konnte nicht bestätigt werden. Bitte prüfen Sie Ihr Postfach, bevor Sie es erneut versuchen.";
  }
  redirect("/konto/registrieren?eingereicht=1");
}
