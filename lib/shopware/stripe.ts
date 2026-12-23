import "server-only";
import Stripe from "stripe";
import { createHash } from "node:crypto";
import { releasePolicy } from "../release";
import { sandboxCards, paymentKind } from "./payment-methods";
import { confirmedSubmission, durableSubmission } from "./submission-store";
import { canCheckout, type Customer } from "./account";
import { eligibleTransaction } from "./payment";
import { isShopwareId } from "./urls";
import { storefrontOrigin } from "./config";

export function stripeEnabled() {
  const policy = releasePolicy();
  const origin = URL.parse(process.env.SHOPWARE_STORE_API_URL || "");
  return !!(
    policy.writes &&
    !policy.live &&
    sandboxCards(process.env) &&
    origin?.protocol === "https:" &&
    !origin.username &&
    !origin.password &&
    origin.pathname === "/store-api" &&
    !origin.search &&
    !origin.hash &&
    !/(^|\.)(viero-deutschland\.de|oberflaechenwelt\.com)\.?$/i.test(
      origin.hostname,
    )
  );
}
export function stripeClient() {
  if (!stripeEnabled()) throw Error("Sandbox unavailable");
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    timeout: 10000,
    maxNetworkRetries: 1,
    httpClient: Stripe.createFetchHttpClient(),
  });
}
const channel = () => releasePolicy().expectedChannel;
const ownerKey = (customer: Customer) =>
  "stripe-customer:" + channel() + ":" + customer.id;
const intentKey = (id: string) => "stripe-intent:" + channel() + ":" + id;
const hash = (key: string) =>
  createHash("sha256")
    .update(storefrontOrigin() + key)
    .digest("hex");
export type CardOptions = {
  key: string;
  registered: boolean;
  cards: { id: string; label: string }[];
};
export async function cardOptions(
  customer: Customer,
): Promise<CardOptions | undefined> {
  if (!stripeEnabled() || !canCheckout(customer)) return;
  const owner = customer.guest
    ? undefined
    : await confirmedSubmission(ownerKey(customer));
  const methods = owner
    ? (
        await stripeClient().paymentMethods.list({
          customer: owner,
          type: "card",
          limit: 100,
        })
      ).data
    : [];
  return {
    key: process.env.STRIPE_PUBLISHABLE_KEY!,
    registered: !customer.guest,
    cards: methods.flatMap((m) =>
      m.card && m.customer === owner && !m.card.wallet && !m.livemode
        ? [
            {
              id: m.id,
              label: m.card.brand.toUpperCase() + " •••• " + m.card.last4,
            },
          ]
        : [],
    ),
  };
}

export function acceptsCard(
  m: Pick<Stripe.PaymentMethod, "customer" | "card" | "type" | "livemode">,
  owner?: string,
) {
  return (
    !m.livemode &&
    m.type === "card" &&
    !!m.card &&
    !m.card.wallet &&
    (m.customer === null || (!!owner && m.customer === owner))
  );
}
export async function validateCard(
  customer: Customer,
  pm: string,
  save: boolean,
) {
  if (
    !stripeEnabled() ||
    !canCheckout(customer) ||
    !/^pm_[A-Za-z0-9]{6,128}$/.test(pm) ||
    (save && customer.guest)
  )
    throw Error("Invalid card choice");
  const owner = customer.guest
    ? undefined
    : await confirmedSubmission(ownerKey(customer));
  const method = await stripeClient().paymentMethods.retrieve(pm);
  if (method.id !== pm || !acceptsCard(method, owner))
    throw Error("Invalid payment owner");
  return { owner, attached: !!method.customer, last4: method.card!.last4 };
}
export async function cardIntent(
  id: string,
  customer: Customer,
  pm: string,
  save: boolean,
  displayedTotal: number,
) {
  if (!isShopwareId(id)) throw Error("Invalid order");
  const stripe = stripeClient();
  const { owner, attached } = await validateCard(customer, pm, save);
  const tx = await eligibleTransaction(id, customer);
  if (
    !tx ||
    paymentKind(tx.paymentMethod) !== "card" ||
    !isShopwareId(tx.id) ||
    tx.stateMachineState.technicalName !== "open"
  )
    throw Error("Transaction unavailable");
  const amount = Math.round(tx.amount.totalPrice * 100);
  if (
    tx.amount.totalPrice !== displayedTotal ||
    !Number.isSafeInteger(amount) ||
    amount < 50
  )
    throw Error("Invalid total");
  const key = intentKey(id);
  const intentId = await durableSubmission(
    key,
    async () => {
      let buyer = attached ? owner : undefined;
      if (save && !customer.guest) {
        const key = ownerKey(customer);
        buyer =
          owner ||
          (await durableSubmission(
            key,
            async () =>
              (
                await stripe.customers.create(
                  { metadata: { viero: hash(key) } },
                  { idempotencyKey: hash(key) },
                )
              ).id,
            () => false,
          ));
      }
      const intent = await stripe.paymentIntents.create(
        {
          amount,
          currency: "eur",
          allowed_payment_method_types: ["card"],
          customer: buyer,
          setup_future_usage: save ? "on_session" : undefined,
          metadata: {
            order: id,
            transaction: tx.id,
            channel: channel(),
            method: tx.paymentMethod.id!,
          },
        },
        { idempotencyKey: hash(key) },
      );
      return intent.id;
    },
    () => false,
  );
  const intent = await stripe.paymentIntents.retrieve(intentId);
  if (
    intent.id !== intentId ||
    intent.payment_method_types.length !== 1 ||
    intent.payment_method_types[0] !== "card" ||
    intent.livemode ||
    intent.amount !== amount ||
    intent.currency !== "eur" ||
    intent.metadata.order !== id ||
    intent.metadata.transaction !== tx.id ||
    intent.metadata.channel !== channel() ||
    intent.metadata.method !== tx.paymentMethod.id ||
    !intent.client_secret ||
    ![
      "requires_payment_method",
      "requires_confirmation",
      "requires_action",
    ].includes(intent.status)
  )
    throw Error("Payment unavailable");
  if (
    intent.customer &&
    (customer.guest ||
      intent.customer !== (await confirmedSubmission(ownerKey(customer))))
  )
    throw Error("Invalid customer");
  if (!!intent.setup_future_usage !== save || (attached && !intent.customer))
    throw Error("Payment consent changed");
  return intent.client_secret;
}

export function matchesSettlement(
  intent: Pick<
    Stripe.PaymentIntent,
    | "status"
    | "payment_method_types"
    | "livemode"
    | "currency"
    | "amount"
    | "amount_received"
    | "metadata"
  >,
  order: {
    id: string;
    amountTotal: number;
    salesChannelId: string;
    currency: { isoCode: string };
    stateMachineState: { technicalName: string };
    transactions: {
      id: string;
      paymentMethodId: string;
      amount: { totalPrice: number };
      stateMachineState: { technicalName: string };
    }[];
  },
  channelId: string,
  method: string,
) {
  const tx = order.transactions[0];
  return (
    !!tx &&
    order.transactions.length === 1 &&
    !intent.livemode &&
    intent.status === "succeeded" &&
    intent.payment_method_types.length === 1 &&
    intent.payment_method_types[0] === "card" &&
    intent.currency === "eur" &&
    order.currency.isoCode === "EUR" &&
    intent.amount > 0 &&
    intent.amount_received === intent.amount &&
    order.id === intent.metadata.order &&
    order.salesChannelId === channelId &&
    intent.metadata.channel === channelId &&
    tx.id === intent.metadata.transaction &&
    tx.paymentMethodId === method &&
    intent.metadata.method === method &&
    tx.amount.totalPrice === order.amountTotal &&
    Math.round(order.amountTotal * 100) === intent.amount &&
    ["open", "in_progress"].includes(order.stateMachineState.technicalName) &&
    ["open", "paid"].includes(tx.stateMachineState.technicalName)
  );
}

// Only the signed success webhook can request a Shopware paid transition.
// A failed card attempt leaves the same open transaction and intent retryable.
export async function settleCard(intentId: string) {
  const intent = await stripeClient().paymentIntents.retrieve(intentId, {
    expand: ["latest_charge"],
  });
  const { order, transaction } = intent.metadata;
  const charge = intent.latest_charge;
  if (
    intent.id !== intentId ||
    !charge ||
    typeof charge === "string" ||
    charge.payment_intent !== intent.id ||
    charge.livemode !== false ||
    charge.amount_captured !== intent.amount ||
    charge.currency !== "eur" ||
    !charge.paid ||
    !charge.captured ||
    charge.refunded ||
    charge.amount_refunded ||
    charge.disputed ||
    charge.payment_method_details?.type !== "card" ||
    !charge.payment_method_details.card ||
    charge.payment_method_details.card.wallet ||
    !isShopwareId(order) ||
    !isShopwareId(transaction) ||
    (await confirmedSubmission(intentKey(order))) !== intent.id
  )
    throw Error("Unmatched intent");
  const api = async (path: string, body: object, token?: string) => {
    const response = await fetch(storefrontOrigin() + "/api/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Shopware payment update failed");
    return response;
  };
  const { access_token } = await (
    await api("oauth/token", {
      grant_type: "client_credentials",
      client_id: process.env.SHOPWARE_PAYMENT_CLIENT_ID,
      client_secret: process.env.SHOPWARE_PAYMENT_CLIENT_SECRET,
    })
  ).json();
  if (!access_token) throw Error("No authorization");
  const read = async () => {
    const { data } = await (
      await api(
        "search/order",
        {
          ids: [order],
          associations: {
            currency: {},
            stateMachineState: {},
            transactions: { associations: { stateMachineState: {} } },
          },
        },
        access_token,
      )
    ).json();
    if (
      data?.length !== 1 ||
      !matchesSettlement(
        intent,
        data[0],
        channel(),
        process.env.SHOPWARE_CREDIT_CARD_METHOD_ID!,
      )
    )
      throw Error("Unmatched order");
    return data[0].transactions[0].stateMachineState.technicalName;
  };
  if ((await read()) === "paid") return;
  await api(
    "_action/order_transaction/" + transaction + "/state/paid",
    {},
    access_token,
  );
  if ((await read()) !== "paid") throw Error("Unconfirmed settlement");
}
