export type QuantityLimits = {
  minPurchase?: number | null;
  maxPurchase?: number | null;
  purchaseSteps?: number | null;
};
export function quantityLimits(info?: QuantityLimits | null) {
  return {
    min: info?.minPurchase ?? 1,
    max: info?.maxPurchase ?? Number.MAX_SAFE_INTEGER,
    step: info?.purchaseSteps ?? 1,
  };
}
export function validQuantity(quantity: number, info?: QuantityLimits | null) {
  const { min, max, step } = quantityLimits(info);
  return (
    Number.isSafeInteger(quantity) &&
    quantity >= Math.max(1, min) &&
    quantity <= max &&
    step > 0 &&
    (quantity - min) % step === 0
  );
}
