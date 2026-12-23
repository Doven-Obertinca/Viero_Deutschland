import { stripeClient, stripeEnabled, settleCard } from "@/lib/shopware/stripe";
export async function POST(request: Request) {
  if (!stripeEnabled()) return new Response(null, { status: 404 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response(null, { status: 400 });
  if (Number(request.headers.get("content-length")) > 1024 * 1024)
    return new Response(null, { status: 413 });
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(
      Buffer.from(await request.arrayBuffer()),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return new Response(null, { status: 400 });
  }
  if (
    event.livemode ||
    event.type !== "payment_intent.succeeded" ||
    event.data.object.metadata.channel !==
      process.env.SHOPWARE_EXPECTED_CHANNEL_ID
  )
    return new Response(null, { status: 204 });
  try {
    await settleCard(event.data.object.id);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
