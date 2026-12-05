import type { Order } from "../types/order.types";
import { formatPrice } from "./formatters";

export type WhatsAppTemplateKey =
  | "received"
  | "paymentPending"
  | "paymentApproved"
  | "delivered";

export function getTemplateKeyForOrder(order: Order): WhatsAppTemplateKey {
  if (order.status === "delivered") return "delivered";
  if (order.paymentStatus === "approved") return "paymentApproved";
  if ((order.paymentStatusHistory?.length ?? 0) <= 1) return "received";
  return "paymentPending";
}

function orderFolio(order: Order): string {
  return order.id.slice(0, 8);
}

export function buildWhatsAppMessage(
  order: Order,
  templateKey: WhatsAppTemplateKey,
): string {
  const name = order.shippingAddress.fullName.split(" ")[0];
  const folio = orderFolio(order);
  const total = formatPrice(order.total);

  switch (templateKey) {
    case "received":
      return `Hola ${name}! 👋 Te escribimos de *Meraki aca®*, recibimos tu pedido *#${folio}* por un total de ${total}. En cuanto confirmemos tu pago te avisamos por aquí. ¡Gracias por tu compra! 🌿`;
    case "paymentPending":
      return `Hola ${name}! 👋 Seguimos esperando la confirmación de tu pago del pedido *#${folio}* (${total}). Si ya realizaste el pago, compártenos tu comprobante por este medio para agilizar la confirmación.`;
    case "paymentApproved":
      return `Hola ${name}! 🎉 Tu pago del pedido *#${folio}* (${total}) fue *aprobado*. Ya estamos preparando tu pedido, te seguiremos informando conforme avance.`;
    case "delivered":
      return `Hola ${name}! 📦 Tu pedido *#${folio}* ya fue *entregado*. ¡Esperamos que lo disfrutes! Si tienes alguna duda o comentario, aquí estamos para ayudarte.`;
  }
}

export function buildWhatsAppLink(
  order: Order,
  templateKey: WhatsAppTemplateKey = getTemplateKeyForOrder(order),
): string {
  const phone = order.shippingAddress.phone.replace(/\D/g, "");
  const text = buildWhatsAppMessage(order, templateKey);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
