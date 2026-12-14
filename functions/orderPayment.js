const { FieldValue, Timestamp } = require("firebase-admin/firestore");

/**
 * Aplica el estado de un pago a la orden y dice qué efectos faltan.
 */
const runPaymentTransaction = async (
  db,
  orderRef,
  {
    mercadoPagoPaymentId,
    paymentStatus,
    paymentTypeId,
    paymentMethodId,
    note,
  },
) => {
  // Las marcas viven dentro del callback: Firestore puede reintentarlo y solo
  // cuenta lo que decida el intento que se confirma.
  return db.runTransaction(async (transaction) => {
    let shouldReduceStock = false;
    let orderItems = [];
    let paymentStatusChanged = false;
    let orderForNotification = null;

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

    return {
      shouldReduceStock,
      orderItems,
      paymentStatusChanged,
      orderForNotification,
    };
  });
};

module.exports = { runPaymentTransaction };
