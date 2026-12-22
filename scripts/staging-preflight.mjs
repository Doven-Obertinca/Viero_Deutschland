// Read-only. Supply a separate staging environment, never the production key.
import { pathToFileURL } from "node:url";
export async function inspectStaging(env, request = fetch) {
  const api = URL.parse(env.SHOPWARE_STORE_API_URL || "");
  const channel = env.SHOPWARE_EXPECTED_CHANNEL_ID;
  const group = env.SHOPWARE_STAGING_GUEST_GROUP_ID;
  const key = env.SHOPWARE_STORE_API_ACCESS_KEY;
  if (
    !api ||
    api.protocol !== "https:" ||
    api.username ||
    api.password ||
    api.search ||
    api.hash ||
    !/^\/store-api\/?$/.test(api.pathname) ||
    [
      "viero-deutschland.de",
      "www.viero-deutschland.de",
      "shopware.viero-deutschland.de",
      "oberflaechenwelt.com",
      "www.oberflaechenwelt.com",
      "viero-frontend.pinkaffe.de",
    ].includes(api.hostname.replace(/\.$/, "")) ||
    !key?.trim() ||
    !/^[a-f0-9]{32}$/.test(channel || "") ||
    [
      "01907421f12572c39efe08062d1036d5",
      "c9720f90db6b404cac8237a2f3929bb3",
      "98432def39fc4624b33213a56b8c944d",
    ].includes(channel) ||
    !/^[a-f0-9]{32}$/.test(group || "") ||
    group === "01910c9a7541773c8463c17cc8893e9c" ||
    env.SHOPWARE_ENVIRONMENT !== "staging" ||
    env.VIERO_RELEASE_MODE !== "preview" ||
    env.VIERO_STAGING_WRITES !== "false" ||
    env.VIERO_LAUNCH_APPROVED !== "false" ||
    env.VIERO_INVOICE_VERIFIED !== "false" ||
    env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID?.trim() ||
    env.SHOPWARE_CREDIT_CARD_METHOD_ID?.trim() ||
    env.VIERO_PREVIEW_REAL_REGISTRATION === "true" ||
    env.VIERO_REGISTRATION_SANDBOX === "true"
  )
    throw Error("unsafe or incomplete configuration");
  const headers = { "sw-access-key": key, "Content-Type": "application/json" };
  async function read(path, options = {}) {
    const response = await request(api.href.replace(/\/$/, "") + path, {
      ...options,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("request failed");
    return response.json();
  }
  const c = await read("/context");
  if (
    c.customer ||
    !c.token ||
    c.salesChannel?.active !== true ||
    c.salesChannel.id !== channel ||
    c.currentCustomerGroup?.id !== group ||
    c.currentCustomerGroup.displayGross !== true ||
    (c.taxState ?? c.context?.taxState) !== "gross" ||
    c.currency?.isoCode !== "EUR" ||
    c.shippingLocation?.country?.iso !== "DE"
  )
    throw Error("unexpected context");
  headers["sw-context-token"] = c.token;
  const methods = await read("/payment-method?onlyAvailable=1", {
    method: "POST",
    body: JSON.stringify({ limit: 100 }),
  });
  if (
    !Array.isArray(methods.elements) ||
    methods.elements.length !== 1 ||
    !methods.elements.some(
      (m) =>
        m.active === true &&
        m.technicalName === "payment_prepayment" &&
        m.id &&
        m.id === c.paymentMethod?.id,
    )
  )
    throw Error("expected Vorkasse as the only guest method");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  inspectStaging(process.env)
    .then(() => {
      console.log(
        "PASS guest context and Vorkasse only. Isolation still requires hosting verification.",
      );
    })
    .catch(() => {
      console.error(
        "BLOCKED: staging settings, context or payment preflight failed. Writes remain unauthorized.",
      );
      process.exitCode = 1;
    });
}
