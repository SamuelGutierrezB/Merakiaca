const LOW_STOCK_THRESHOLD = 3;

/**
 * Decide qué notificación (si alguna) corresponde a un cambio de stock de una
 * tela. Pura — no toca Firestore ni FCM, para poder testearla sin mocks.
 *
 * @param {{stock: number}} prevFabric
 * @param {{stock: number}} fabric
 * @returns {null | { type: "out_of_stock" | "low_stock" }}
 */
function determineStockNotification(prevFabric, fabric) {
  const justRanOut = prevFabric.stock > 0 && fabric.stock === 0;
  if (justRanOut) {
    // Más específico y urgente que "stock bajo" — nunca se manda también
    // stock bajo para la misma tela en el mismo cambio.
    return { type: "out_of_stock" };
  }

  const crossedLowStock =
    prevFabric.stock > LOW_STOCK_THRESHOLD && fabric.stock <= LOW_STOCK_THRESHOLD;
  if (crossedLowStock) {
    return { type: "low_stock" };
  }

  return null;
}

module.exports = { determineStockNotification, LOW_STOCK_THRESHOLD };
