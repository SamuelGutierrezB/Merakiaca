const { FieldValue, Timestamp } = require("firebase-admin/firestore");

const readFabricUpdates = async (transaction, products, items) => {
  const list = Array.isArray(items) ? items : [];
  const updates = [];

  for (const productId of new Set(list.map((item) => item.productId))) {
    const ref = products.doc(productId);
    const snapshot = await transaction.get(ref);

    // El cobro ya ocurrió: un producto borrado no puede impedir marcarlo.
    if (!snapshot.exists) {
      console.error(`Producto no encontrado al descontar stock: ${productId}`);
      continue;
    }

    const fabrics = (snapshot.data().fabrics || []).map((fabric) => {
      const sold = list
        .filter((item) => item.productId === productId && item.fabricId === fabric.id)
        .reduce((total, item) => total + Number(item.quantity || 0), 0);

      return sold
        ? { ...fabric, stock: Math.max(0, Number(fabric.stock || 0) - sold) }
        : fabric;
    });

    updates.push({ ref, fabrics });
  }

  return updates;
};

/**
 * Aplica el estado de un pago a la orden, descuenta el stock y dice qué falta avisar.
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
  const products = db.collection("products");

  // Las marcas viven dentro del callback: Firestore puede reintentarlo y solo
  // cuenta lo que decida el intento que se confirma.
  return db.runTransaction(async (transaction) => {
    let stockReduced = false;
    let fabricUpdates = [];
    let paymentStatusChanged = false;
    let orderForNotification = null;

    const orderSnapshot = await transaction.get(orderRef);

    if (!orderSnapshot.exists) {
      return { orderMissing: true };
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

      stockReduced = true;
      // El stock cambia en esta misma transacción, y Firestore exige leer los
      // productos antes de la primera escritura.
      fabricUpdates = await readFabricUpdates(transaction, products, order.items);
    }

    if (Object.keys(updateData).length > 1) {
      transaction.update(orderRef, updateData);
    }

    for (const { ref, fabrics } of fabricUpdates) {
      transaction.update(ref, {
        fabrics,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      stockReduced,
      paymentStatusChanged,
      orderForNotification,
    };
  });
};

module.exports = { runPaymentTransaction };
