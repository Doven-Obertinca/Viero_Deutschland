export function matchesOrderChannel(order: { salesChannelId?: string }) {
  const expected = process.env.SHOPWARE_EXPECTED_CHANNEL_ID;
  return (
    !!expected &&
    /^[a-f0-9]{32}$/.test(expected) &&
    order.salesChannelId === expected
  );
}
