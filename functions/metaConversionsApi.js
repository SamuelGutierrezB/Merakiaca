const crypto = require("node:crypto");

/**
 * Normaliza y hashea (SHA-256) un dato de cliente para la Conversions API de
 * Meta: trim + minúsculas antes de hashear, como exige Meta. Devuelve null si
 * no hay valor (el campo simplemente se omite del payload).
 */
function hashCustomerField(value) {
  if (typeof value !== "string" || value.trim() === "") return null;
  const normalized = value.trim().toLowerCase();
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

/**
 * Normaliza un teléfono a solo dígitos antes de hashear (requerido por Meta:
 * sin espacios, guiones ni símbolos). No agrega lada si no viene incluida —
 * se asume que shippingAddress.phone ya trae el formato que el cliente usa.
 */
function hashPhoneNumber(phone) {
  if (typeof phone !== "string") return null;
  const digitsOnly = phone.replace(/\D/g, "");
  return hashCustomerField(digitsOnly || null);
}

/**
 * Arma el payload de un evento Purchase para la Conversions API de Meta
 * (POST a https://graph.facebook.com/<version>/<pixelId>/events), a partir de
 * una orden real de Firestore. El valor viene siempre de order.total (fuente
 * de verdad server-side, ver MRK-012) — nunca de datos que mande el cliente.
 *
 * @param {{orderId: string, total: number, phone?: string, email?: string, eventSourceUrl?: string}} params
 * @returns {{data: Array<object>}}
 */
function buildPurchaseEventPayload({
  orderId,
  total,
  phone,
  email,
  eventSourceUrl = "https://merakiaca.com",
}) {
  const hashedPhone = hashPhoneNumber(phone);
  const hashedEmail = hashCustomerField(email);

  const userData = {
    ...(hashedEmail && { em: [hashedEmail] }),
    ...(hashedPhone && { ph: [hashedPhone] }),
  };

  return {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: `purchase_${orderId}`,
        event_source_url: eventSourceUrl,
        action_source: "website",
        user_data: userData,
        custom_data: {
          currency: "MXN",
          value: total,
          content_ids: [orderId],
        },
      },
    ],
  };
}

module.exports = {
  hashCustomerField,
  hashPhoneNumber,
  buildPurchaseEventPayload,
};
