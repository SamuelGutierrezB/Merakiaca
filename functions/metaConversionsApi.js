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

const META_GRAPH_API_VERSION = "v21.0";
const MEXICO_COUNTRY_CODE = "52";

/**
 * Normaliza un teléfono a solo dígitos antes de hashear. Meta exige la lada de
 * país, así que un número nacional de 10 dígitos recibe el 52.
 */
function hashPhoneNumber(phone) {
  if (typeof phone !== "string") return null;
  const digitsOnly = phone.replace(/\D/g, "");
  if (digitsOnly.length === 10) {
    return hashCustomerField(`${MEXICO_COUNTRY_CODE}${digitsOnly}`);
  }
  return hashCustomerField(digitsOnly || null);
}

/**
 * Arma el payload de un evento Purchase para la Conversions API de Meta
 * (POST a https://graph.facebook.com/<version>/<pixelId>/events), a partir de
 * una orden real de Firestore. El valor viene siempre de order.total (fuente
 * de verdad server-side, ver MRK-012) — nunca de datos que mande el cliente.
 *
 * @param {{orderId: string, total: number, items?: Array<{productId?: string}>, phone?: string, email?: string, userAgent?: string, eventSourceUrl?: string}} params
 * @returns {{data: Array<object>}}
 */
function buildPurchaseEventPayload({
  orderId,
  total,
  phone,
  email,
  items = [],
  userAgent,
  eventSourceUrl = "https://merakiaca.com",
}) {
  const hashedPhone = hashPhoneNumber(phone);
  const hashedEmail = hashCustomerField(email);

  const userData = {
    ...(hashedEmail && { em: [hashedEmail] }),
    ...(hashedPhone && { ph: [hashedPhone] }),
    ...(userAgent && { client_user_agent: userAgent }),
  };
  const productIds = [
    ...new Set(items.map((item) => item.productId).filter(Boolean)),
  ];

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
          content_type: "product",
          content_ids: productIds,
        },
      },
    ],
  };
}

/**
 * Envía el Purchase de una orden pagada. No hace nada si faltan el Pixel ID o
 * el token.
 */
async function sendPurchaseEvent({
  orderId,
  order,
  pixelId,
  accessToken,
  fetchImpl = fetch,
}) {
  if (!pixelId || !accessToken) return;

  const payload = buildPurchaseEventPayload({
    orderId,
    total: Number(order.total) || 0,
    items: Array.isArray(order.items) ? order.items : [],
    phone: order.shippingAddress?.phone,
    email: order.customerEmail,
    userAgent: order.metaClientUserAgent,
  });

  const response = await fetchImpl(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Meta Conversions API failed (${response.status}): ${text}`);
  }
}

module.exports = {
  sendPurchaseEvent,
  hashCustomerField,
  hashPhoneNumber,
  buildPurchaseEventPayload,
};
