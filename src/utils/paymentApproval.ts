import type { PaymentStatus } from "../types/order.types";

/**
 * Solo la primera aprobación descuenta stock. `paymentApprovedAt` la recuerda
 * aunque el estado cambie después.
 */
export function isFirstApproval(
  order: { paymentStatus: PaymentStatus; paymentApprovedAt?: unknown },
  nextStatus: PaymentStatus,
): boolean {
  return (
    nextStatus === "approved" &&
    order.paymentStatus !== "approved" &&
    !order.paymentApprovedAt
  );
}
