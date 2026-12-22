"use server";
import { redirect } from "next/navigation";
import { registerCustomer } from "@/lib/shopware/registration";
export async function registerBusiness(_: string, form: FormData) {
  const result = await registerCustomer(form);
  if (result === "authenticated") redirect("/konto");
  if (result === "confirm" || result === "submitted")
    redirect(
      "/konto/registrieren?" +
        (form.get("accountType") === "private" ? "typ=privat&" : "") +
        "eingereicht=" +
        (result === "confirm" ? "bestaetigen" : "1"),
    );
  return result;
}
