export type DeliveryType = "pickup" | "shippingLocal" | "shippingForeign";

export const SHIPPING_COSTS: Record<Exclude<DeliveryType, "pickup">, number> = {
  shippingLocal: 150,
  shippingForeign: 150,
};

export function getShippingCost(deliveryType: DeliveryType): number {
  return deliveryType === "pickup" ? 0 : SHIPPING_COSTS[deliveryType];
}
