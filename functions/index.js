const { initializeApp } = require("firebase-admin/app");
const {
  getFirestore,
  FieldValue,
  Timestamp,
} = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const cors = require("cors");

initializeApp();

const { onOrderCreated, onProductStockChanged } = require("./triggers");
const { notifyAdmins } = require("./notifications");
const { calculateValidatedOrderItems } = require("./pricing");
const {
  extractProductIdFromProductPathname,
  buildProductBreakdown,
  computeConversionRate,
} = require("./storeStats");
const { buildPurchaseEventPayload } = require("./metaConversionsApi");

exports.onOrderCreated = onOrderCreated;
exports.onProductStockChanged = onProductStockChanged;

const db = getFirestore();
const mercadoPagoAccessToken = defineSecret("MERCADOPAGO_ACCESS_TOKEN");
const posthogPersonalApiKey = defineSecret("POSTHOG_PERSONAL_API_KEY");
const POSTHOG_API_HOST = "https://us.posthog.com";
const POSTHOG_PROJECT_ID = "789068";
const USERS_COLLECTION = "users";
// Debe mantenerse igual a isAdminEmail() en firestore.rules.
const ADMIN_EMAILS = ["samugutibarona@gmail.com", "merakiaca.c@gmail.com"];
const DEFAULT_SITE_URL = "https://merakiaca.com";
const WEBHOOK_URL =
  "https://us-central1-merakiaca-3a05a.cloudfunctions.net/mpWebhook";
const ALLOWED_ORIGINS = new Set([
  "http://localhost:5173",
  "https://merakiaca.com",
  "https://www.merakiaca.com",
  "https://merakiaca-3a05a.web.app",
  "https://merakiaca-3a05a.firebaseapp.com",
]);
const ALLOWED_MP_BACK_URL_ORIGINS = new Set([
  "https://merakiaca.com",
  "https://www.merakiaca.com",
  "https://merakiaca-3a05a.web.app",
  "https://merakiaca-3a05a.firebaseapp.com",
]);
const PRODUCTS_COLLECTION = "products";
const ORDERS_COLLECTION = "orders";

// CORS middleware
const corsMiddleware = cors({
  origin: Array.from(ALLOWED_ORIGINS),
  credentials: true,
  methods: ["POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
});

const buildBackUrls = (originHeader) => {
  const siteUrl =
    typeof originHeader === "string" &&
    ALLOWED_MP_BACK_URL_ORIGINS.has(originHeader)
      ? originHeader
      : DEFAULT_SITE_URL;

  return {
    success: `${siteUrl}/orden/success`,
    failure: `${siteUrl}/orden/failure`,
    pending: `${siteUrl}/orden/pending`,
  };
};

const mapMercadoPagoStatus = (status) => {
  const normalizedStatus =
    typeof status === "string" ? status.toLowerCase() : "pending";

  if (normalizedStatus === "approved") {
    return "approved";
  }

  if (normalizedStatus === "rejected" || normalizedStatus === "cancelled") {
    return "rejected";
  }

  return "pending";
};

const reduceProductFabricStock = async (productId, fabricId, quantity) => {
  const productRef = db.collection(PRODUCTS_COLLECTION).doc(productId);
  const productSnapshot = await productRef.get();

  if (!productSnapshot.exists) {
    throw new Error(`Producto no encontrado: ${productId}`);
  }

  const product = productSnapshot.data();
  const fabrics = Array.isArray(product.fabrics) ? product.fabrics : [];
  const updatedFabrics = fabrics.map((fabric) => {
    if (fabric.id === fabricId) {
      return {
        ...fabric,
        stock: Math.max(0, Number(fabric.stock || 0) - quantity),
      };
    }

    return fabric;
  });

  await productRef.update({
    fabrics: updatedFabrics,
    updatedAt: FieldValue.serverTimestamp(),
  });
};

const META_GRAPH_API_VERSION = "v21.0";

/**
 * MRK-028: dispara el evento Purchase server-side a la Conversions API de
 * Meta cuando se confirma un pago. No-op si falta META_PIXEL_ID o
 * META_CAPI_ACCESS_TOKEN (pendientes de que la clienta entregue el acceso al
 * Business Manager) — nunca bloquea ni afecta el flujo real de pago.
 */
const sendMetaPurchaseEvent = async (orderId, order) => {
  const pixelId = process.env.META_PIXEL_ID;
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!pixelId || !accessToken) return;

  const payload = buildPurchaseEventPayload({
    orderId,
    total: toSafeNumber(order.total, 0),
    phone: order.shippingAddress?.phone,
  });

  const response = await fetch(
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
};

const applyOrderPaymentUpdate = async ({
  orderId,
  mercadoPagoPaymentId,
  mercadoPagoStatus,
  paymentTypeId,
  paymentMethodId,
  note,
}) => {
  const orderRef = db.collection(ORDERS_COLLECTION).doc(orderId);
  let shouldReduceStock = false;
  let orderItems = [];
  const paymentStatus = mapMercadoPagoStatus(mercadoPagoStatus);
  let paymentStatusChanged = false;
  let orderForNotification = null;

  await db.runTransaction(async (transaction) => {
    const orderSnapshot = await transaction.get(orderRef);

    if (!orderSnapshot.exists) {
      throw new Error("La orden no existe.");
    }

    const order = orderSnapshot.data();
    const now = Timestamp.now();
    const updateData = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (
      mercadoPagoPaymentId &&
      order.mercadoPagoPaymentId !== mercadoPagoPaymentId
    ) {
      updateData.mercadoPagoPaymentId = mercadoPagoPaymentId;
    }

    if (paymentTypeId && order.paymentTypeId !== paymentTypeId) {
      updateData.paymentTypeId = paymentTypeId;
    }

    if (paymentMethodId && order.paymentMethodId !== paymentMethodId) {
      updateData.paymentMethodId = paymentMethodId;
    }

    if (order.paymentStatus !== paymentStatus) {
      updateData.paymentStatus = paymentStatus;
      updateData.paymentStatusHistory = FieldValue.arrayUnion({
        paymentStatus,
        changedAt: now,
        changedBy: "mercadopago-webhook",
        note: note || null,
      });
      paymentStatusChanged = true;
      orderForNotification = order;
    }

    if (paymentStatus === "approved" && !order.paymentApprovedAt) {
      updateData.paymentApprovedAt = now;

      if (order.status !== "processing") {
        updateData.status = "processing";
        updateData.statusHistory = FieldValue.arrayUnion({
          status: "processing",
          changedAt: now,
          changedBy: "mercadopago-webhook",
          note: "Estado actualizado automáticamente al aprobar el pago",
        });
      }

      shouldReduceStock = true;
      orderItems = Array.isArray(order.items) ? order.items : [];
    }

    if (Object.keys(updateData).length > 1) {
      transaction.update(orderRef, updateData);
    }
  });

  if (shouldReduceStock) {
    for (const item of orderItems) {
      await reduceProductFabricStock(
        item.productId,
        item.fabricId,
        item.quantity,
      );
    }
  }

  if (paymentStatusChanged && orderForNotification) {
    const customerName =
      orderForNotification.shippingAddress?.fullName || "Cliente";

    try {
      if (paymentStatus === "approved") {
        await notifyAdmins({
          type: "sale",
          title: "Nueva venta \u{1F389}",
          body: `$${toSafeNumber(orderForNotification.total, 0)} — ${customerName}`,
          data: { orderId },
        });

        try {
          await sendMetaPurchaseEvent(orderId, orderForNotification);
        } catch (error) {
          console.error("Error sending Meta Purchase event:", error);
        }
      } else if (paymentStatus === "rejected") {
        await notifyAdmins({
          type: "payment_rejected",
          title: "Pago rechazado",
          body: `Orden de ${customerName} — pago rechazado`,
          data: { orderId },
        });
      }
    } catch (error) {
      console.error("Error in applyOrderPaymentUpdate notifyAdmins:", error);
    }
  }

  return { paymentStatus, stockReduced: shouldReduceStock };
};

const fetchMercadoPagoPayment = async (paymentId, accessToken) => {
  const response = await fetch(
    `https://api.mercadopago.com/v1/payments/${paymentId}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    },
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(
      errorBody.message || `Mercado Pago error ${response.status}`,
    );
  }

  return response.json();
};

const extractPaymentIdFromNotification = (req) => {
  const queryPaymentId =
    req.query?.id || req.query?.["data.id"] || req.query?.data?.id;

  if (queryPaymentId) {
    return String(queryPaymentId);
  }

  if (req.body?.data?.id) {
    return String(req.body.data.id);
  }

  if (req.body?.id) {
    return String(req.body.id);
  }

  if (typeof req.body?.resource === "string") {
    const match = req.body.resource.match(/payments\/(\d+)/i);
    if (match) {
      return match[1];
    }
  }

  return null;
};

/**
 * Autentica con Firebase Auth usando el Authorization header.
 */
const verifyIdToken = async (authHeaderValue) => {
  if (!authHeaderValue || !authHeaderValue.startsWith("Bearer ")) {
    throw new Error("No token provided");
  }
  const token = authHeaderValue.slice(7);
  const decodedToken = await getAuth().verifyIdToken(token);
  return decodedToken;
};

const toSafeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

exports.mpCreatePreference = onRequest(
  { region: "us-central1", secrets: [mercadoPagoAccessToken] },
  (req, res) => {
    corsMiddleware(req, res, async () => {
      try {
        if (req.method === "OPTIONS") {
          return res.status(204).send("");
        }

        if (req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed" });
        }

        const authHeader = req.headers.authorization;
        if (!authHeader) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        let uid;
        try {
          const decodedToken = await verifyIdToken(authHeader);
          uid = decodedToken.uid;
        } catch (err) {
          return res.status(401).json({ error: "Invalid token" });
        }

        const { orderId } = req.body;
        if (typeof orderId !== "string" || !orderId.trim()) {
          return res.status(400).json({ error: "orderId is required" });
        }

        const orderRef = db.collection(ORDERS_COLLECTION).doc(orderId);
        const orderSnapshot = await orderRef.get();

        if (!orderSnapshot.exists) {
          return res.status(404).json({ error: "Order not found" });
        }

        const order = orderSnapshot.data();
        if (!order || order.userId !== uid) {
          return res.status(403).json({ error: "Access denied" });
        }

        const rawItems = Array.isArray(order.items) ? order.items : [];
        if (rawItems.length === 0) {
          return res.status(400).json({ error: "Order has no valid items" });
        }

        // MRK-012: el precio real sale siempre del catalogo (products/), nunca de lo
        // que la orden trae guardado (order.total/item.unitPrice son datos del cliente
        // y no se usan para calcular cuanto se cobra).
        const productIds = [...new Set(rawItems.map((item) => item.productId))];
        const productDocs = await db.getAll(
          ...productIds.map((id) => db.collection(PRODUCTS_COLLECTION).doc(id)),
        );
        const productsById = new Map(
          productDocs
            .filter((doc) => doc.exists)
            .map((doc) => [doc.id, doc.data()]),
        );

        let validated;
        try {
          validated = calculateValidatedOrderItems(rawItems, productsById);
        } catch (err) {
          return res.status(400).json({ error: err.message });
        }

        const shipping = Math.max(0, toSafeNumber(order.shipping, 0));
        const tax = Math.max(0, toSafeNumber(order.tax, 0));

        const items = validated.items.map((item, index) => ({
          id: item.productId,
          title: `${rawItems[index].productName} - ${rawItems[index].fabricName}`,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          currency_id: "MXN",
        }));

        if (shipping > 0) {
          items.push({
            id: "shipping",
            title: "Envio",
            quantity: 1,
            unit_price: Math.round(shipping * 100) / 100,
            currency_id: "MXN",
          });
        }

        if (tax > 0) {
          items.push({
            id: "tax",
            title: "Impuestos",
            quantity: 1,
            unit_price: Math.round(tax * 100) / 100,
            currency_id: "MXN",
          });
        }

        const accessToken = mercadoPagoAccessToken.value();
        if (!accessToken) {
          return res
            .status(500)
            .json({ error: "MP credentials not configured" });
        }

        // MRK-002: la preferencia expira a los 30 min de creada para no dejar
        // links de pago abiertos indefinidamente.
        const preferenceCreatedAt = new Date();
        const preferenceExpiresAt = new Date(
          preferenceCreatedAt.getTime() + 30 * 60 * 1000,
        );

        const mpResponse = await fetch(
          "https://api.mercadopago.com/checkout/preferences",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              items,
              external_reference: orderId,
              back_urls: buildBackUrls(req.headers.origin),
              notification_url: WEBHOOK_URL,
              auto_return: "approved",
              statement_descriptor: "MERAKIACA",
              expires: true,
              expiration_date_from: preferenceCreatedAt.toISOString(),
              expiration_date_to: preferenceExpiresAt.toISOString(),
              payer:
                typeof order.customerEmail === "string"
                  ? { email: order.customerEmail }
                  : undefined,
            }),
          },
        );

        if (!mpResponse.ok) {
          const errorBody = await mpResponse.json().catch(() => ({}));
          return res.status(400).json({
            error: `Mercado Pago rejected preference: ${errorBody.message || mpResponse.statusText}`,
          });
        }

        const preference = await mpResponse.json();

        await orderRef.update({
          mercadoPagoPreferenceId: preference.id,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return res.status(200).json({
          preferenceId: preference.id,
          initPoint: preference.init_point,
          sandboxInitPoint: preference.sandbox_init_point ?? null,
        });
      } catch (error) {
        console.error("Error in mpCreatePreference:", error);
        return res.status(500).json({ error: "Internal server error" });
      }
    });
  },
);

exports.mpSyncPaymentStatus = onRequest(
  { region: "us-central1", secrets: [mercadoPagoAccessToken] },
  (req, res) => {
    corsMiddleware(req, res, async () => {
      try {
        if (req.method === "OPTIONS") {
          return res.status(204).send("");
        }

        if (req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed" });
        }

        const authHeader = req.headers.authorization;
        if (!authHeader) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const decodedToken = await verifyIdToken(authHeader);
        const { orderId, paymentId } = req.body || {};

        if (typeof orderId !== "string" || !orderId.trim()) {
          return res.status(400).json({ error: "orderId is required" });
        }

        const orderRef = db.collection(ORDERS_COLLECTION).doc(orderId);
        const orderSnapshot = await orderRef.get();

        if (!orderSnapshot.exists) {
          return res.status(404).json({ error: "Order not found" });
        }

        const order = orderSnapshot.data();
        if (!order || order.userId !== decodedToken.uid) {
          return res.status(403).json({ error: "Access denied" });
        }

        const resolvedPaymentId =
          (typeof paymentId === "string" && paymentId.trim()) ||
          order.mercadoPagoPaymentId;

        if (!resolvedPaymentId) {
          return res.status(200).json({
            paymentStatus: order.paymentStatus || "pending",
            mercadoPagoPaymentId: order.mercadoPagoPaymentId || null,
            synced: false,
          });
        }

        const accessToken = mercadoPagoAccessToken.value();
        const payment = await fetchMercadoPagoPayment(
          resolvedPaymentId,
          accessToken,
        );

        if (String(payment.external_reference || "") !== orderId) {
          return res
            .status(400)
            .json({ error: "Payment does not belong to order" });
        }

        const result = await applyOrderPaymentUpdate({
          orderId,
          mercadoPagoPaymentId: String(payment.id),
          mercadoPagoStatus: payment.status,
          paymentTypeId: payment.payment_type_id,
          paymentMethodId: payment.payment_method_id,
          note: "Sincronizado desde el redirect del cliente",
        });

        return res.status(200).json({
          paymentStatus: result.paymentStatus,
          mercadoPagoPaymentId: String(payment.id),
          synced: true,
        });
      } catch (error) {
        console.error("Error in mpSyncPaymentStatus:", error);
        return res.status(500).json({ error: "Internal server error" });
      }
    });
  },
);

exports.mpWebhook = onRequest(
  { region: "us-central1", secrets: [mercadoPagoAccessToken] },
  async (req, res) => {
    try {
      if (req.method !== "POST" && req.method !== "GET") {
        return res.status(405).send("Method not allowed");
      }

      const paymentId = extractPaymentIdFromNotification(req);
      if (!paymentId) {
        return res.status(200).json({ received: true, ignored: true });
      }

      const accessToken = mercadoPagoAccessToken.value();
      const payment = await fetchMercadoPagoPayment(paymentId, accessToken);
      const orderId =
        typeof payment.external_reference === "string"
          ? payment.external_reference.trim()
          : "";

      if (!orderId) {
        return res.status(200).json({ received: true, ignored: true });
      }

      const result = await applyOrderPaymentUpdate({
        orderId,
        mercadoPagoPaymentId: String(payment.id),
        mercadoPagoStatus: payment.status,
        paymentTypeId: payment.payment_type_id,
        paymentMethodId: payment.payment_method_id,
        note: "Actualizado desde webhook de Mercado Pago",
      });

      return res.status(200).json({
        received: true,
        orderId,
        paymentStatus: result.paymentStatus,
      });
    } catch (error) {
      console.error("Error in mpWebhook:", error);
      return res.status(500).json({ received: false });
    }
  },
);

exports.applyOrderPaymentUpdate = applyOrderPaymentUpdate;

const isValidDateString = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);

const runPostHogHogQLQuery = async (hogql, apiKey) => {
  const response = await fetch(
    `${POSTHOG_API_HOST}/api/projects/${POSTHOG_PROJECT_ID}/query/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: { kind: "HogQLQuery", query: hogql },
      }),
    },
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`PostHog query failed (${response.status}): ${text}`);
  }

  return response.json();
};

/**
 * Reporte de conversión del carrito (MRK-023): cuenta vistas de producto y
 * clicks de "agregar al carrito"/"proceder al pago" vía PostHog, y órdenes
 * con pago aprobado directamente desde Firestore (fuente de verdad real,
 * no hace falta correlacionarlo con PostHog).
 */
/**
 * Verifica token + rol de admin (campo Firestore o email en ADMIN_EMAILS,
 * igual que isAdmin()/isAdminEmail() en firestore.rules). Responde el error y
 * devuelve null si no pasa; devuelve el uid si pasa.
 */
const requireAdmin = async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  let uid;
  let email;
  try {
    const decodedToken = await verifyIdToken(authHeader);
    uid = decodedToken.uid;
    email = decodedToken.email;
  } catch (err) {
    res.status(401).json({ error: "Invalid token" });
    return null;
  }

  const userSnap = await db.collection(USERS_COLLECTION).doc(uid).get();
  const isAdminField = userSnap.exists && userSnap.data().isAdmin === true;
  const isAdminEmail = ADMIN_EMAILS.includes(email);
  if (!isAdminField && !isAdminEmail) {
    res.status(403).json({ error: "Admin access required" });
    return null;
  }

  return uid;
};

exports.getCartConversionReport = onRequest(
  { region: "us-central1", secrets: [posthogPersonalApiKey] },
  (req, res) => {
    corsMiddleware(req, res, async () => {
      try {
        if (req.method === "OPTIONS") {
          return res.status(204).send("");
        }

        if (req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed" });
        }

        const uid = await requireAdmin(req, res);
        if (!uid) return;

        const { from, to } = req.body;
        if (!isValidDateString(from) || !isValidDateString(to)) {
          return res
            .status(400)
            .json({ error: "from/to must be YYYY-MM-DD dates" });
        }

        const apiKey = posthogPersonalApiKey.value();
        const dateRangeFilter = `timestamp >= toDateTime('${from}')
             AND timestamp < toDateTime('${to}') + INTERVAL 1 DAY`;

        const [eventCountsResult, uniqueVisitorsResult, productEventsResult] =
          await Promise.all([
            runPostHogHogQLQuery(
              `SELECT event, count() FROM events
               WHERE event IN ('$pageview', 'agregar_al_carrito', 'proceder_al_pago')
                 AND ${dateRangeFilter}
                 AND (event != '$pageview' OR properties.$pathname LIKE '/producto/%')
               GROUP BY event`,
              apiKey,
            ),
            runPostHogHogQLQuery(
              `SELECT count(DISTINCT distinct_id) FROM events
               WHERE event = '$pageview' AND ${dateRangeFilter}`,
              apiKey,
            ),
            runPostHogHogQLQuery(
              `SELECT event, properties.$pathname AS pathname,
                      properties.productId AS productId, count() AS total
               FROM events
               WHERE ${dateRangeFilter}
                 AND (
                   (event = '$pageview' AND properties.$pathname LIKE '/producto/%')
                   OR event = 'agregar_al_carrito'
                 )
               GROUP BY event, pathname, productId`,
              apiKey,
            ),
          ]);

        const counts = { productViews: 0, addToCart: 0, proceedToCheckout: 0 };
        for (const [event, count] of eventCountsResult.results || []) {
          if (event === "$pageview") counts.productViews = Number(count);
          if (event === "agregar_al_carrito") counts.addToCart = Number(count);
          if (event === "proceder_al_pago")
            counts.proceedToCheckout = Number(count);
        }

        const uniqueVisitors = Number(
          uniqueVisitorsResult.results?.[0]?.[0] || 0,
        );

        const eventRows = (productEventsResult.results || []).map(
          ([event, pathname, rawProductId, total]) => ({
            event,
            productId:
              event === "$pageview"
                ? extractProductIdFromProductPathname(pathname)
                : rawProductId || null,
            total,
          }),
        );

        const fromDate = new Date(`${from}T00:00:00Z`);
        const toDate = new Date(`${to}T23:59:59.999Z`);
        const ordersSnap = await db
          .collection(ORDERS_COLLECTION)
          .where("paymentStatus", "==", "approved")
          .where("createdAt", ">=", Timestamp.fromDate(fromDate))
          .where("createdAt", "<=", Timestamp.fromDate(toDate))
          .get();

        let totalRevenue = 0;
        const paidOrderItems = [];
        ordersSnap.forEach((doc) => {
          const order = doc.data();
          totalRevenue += toSafeNumber(order.total, 0);
          for (const item of order.items || []) {
            paidOrderItems.push(item);
          }
        });

        const breakdownProductIds = [
          ...new Set(eventRows.map((row) => row.productId).filter(Boolean)),
        ];
        const productDocs = breakdownProductIds.length
          ? await db.getAll(
              ...breakdownProductIds.map((id) =>
                db.collection(PRODUCTS_COLLECTION).doc(id),
              ),
            )
          : [];
        const productNameById = new Map(
          productDocs
            .filter((doc) => doc.exists)
            .map((doc) => [doc.id, doc.data().name]),
        );

        const completedOrders = ordersSnap.size;

        return res.status(200).json({
          from,
          to,
          productViews: counts.productViews,
          addToCart: counts.addToCart,
          proceedToCheckout: counts.proceedToCheckout,
          completedOrders,
          uniqueVisitors,
          totalRevenue,
          conversionRate: computeConversionRate(completedOrders, uniqueVisitors),
          productBreakdown: buildProductBreakdown(
            eventRows,
            paidOrderItems,
            productNameById,
          ),
        });
      } catch (error) {
        console.error("Error in getCartConversionReport:", error);
        return res.status(500).json({ error: "Internal error" });
      }
    });
  },
);

/**
 * Reporte detallado de clics por zona (MRK-023 ampliado): cuenta clics
 * capturados en elementos marcados a propósito con `data-ph-autocapture` +
 * `data-ph-capture-attribute-zone` (ver src/services/posthog.ts — ya no se
 * captura todo el sitio, solo lo etiquetado). Para zonas que traen además un
 * `product-name`, se desglosa por producto.
 */
exports.getClickZonesReport = onRequest(
  { region: "us-central1", secrets: [posthogPersonalApiKey] },
  (req, res) => {
    corsMiddleware(req, res, async () => {
      try {
        if (req.method === "OPTIONS") {
          return res.status(204).send("");
        }

        if (req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed" });
        }

        const uid = await requireAdmin(req, res);
        if (!uid) return;

        const { from, to } = req.body;
        if (!isValidDateString(from) || !isValidDateString(to)) {
          return res
            .status(400)
            .json({ error: "from/to must be YYYY-MM-DD dates" });
        }

        const result = await runPostHogHogQLQuery(
          `SELECT properties.zone AS zone,
                  properties.\`product-name\` AS productName,
                  count() AS total
           FROM events
           WHERE event = '$autocapture'
             AND properties.zone IS NOT NULL
             AND timestamp >= toDateTime('${from}')
             AND timestamp < toDateTime('${to}') + INTERVAL 1 DAY
           GROUP BY zone, productName
           ORDER BY total DESC`,
          posthogPersonalApiKey.value(),
        );

        const rows = (result.results || []).map(([zone, productName, total]) => ({
          zone,
          productName: productName || null,
          total: Number(total),
        }));

        return res.status(200).json({ from, to, rows });
      } catch (error) {
        console.error("Error in getClickZonesReport:", error);
        return res.status(500).json({ error: "Internal error" });
      }
    });
  },
);
