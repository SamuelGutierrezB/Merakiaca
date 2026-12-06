const {
  onDocumentCreated,
  onDocumentUpdated,
} = require("firebase-functions/v2/firestore");
const { notifyAdmins } = require("./notifications");
const { determineStockNotification } = require("./stockNotifications");

const onOrderCreated = onDocumentCreated(
  { region: "us-central1", document: "orders/{orderId}" },
  async (event) => {
    const order = event.data?.data();
    if (!order) {
      return;
    }

    await notifyAdmins({
      type: "new_order",
      title: "Orden nueva (sin pagar)",
      body: `${order.shippingAddress?.fullName || "Cliente"} — $${order.total ?? 0}`,
      data: { orderId: event.params.orderId },
    });
  },
);

const onProductStockChanged = onDocumentUpdated(
  { region: "us-central1", document: "products/{productId}" },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after) {
      return;
    }

    const beforeFabrics = Array.isArray(before.fabrics) ? before.fabrics : [];
    const afterFabrics = Array.isArray(after.fabrics) ? after.fabrics : [];

    for (const fabric of afterFabrics) {
      const prevFabric = beforeFabrics.find((f) => f.id === fabric.id);
      if (!prevFabric) {
        continue;
      }

      const notification = determineStockNotification(prevFabric, fabric);
      if (!notification) {
        continue;
      }

      if (notification.type === "out_of_stock") {
        await notifyAdmins({
          type: "out_of_stock",
          title: "Producto agotado",
          body: `${after.name || "Producto"} — ${fabric.name} se agotó`,
          data: { productId: event.params.productId },
        });
      } else {
        await notifyAdmins({
          type: "low_stock",
          title: "Stock bajo",
          body: `${after.name || "Producto"} — ${fabric.name}: quedan ${fabric.stock}`,
          data: { productId: event.params.productId },
        });
      }
    }
  },
);

module.exports = { onOrderCreated, onProductStockChanged };
