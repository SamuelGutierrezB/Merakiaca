const toSafeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Extrae el productId de un pathname de la página de producto (`/producto/<id>`),
 * o null si el pathname no corresponde a una. Útil para desglosar los
 * `$pageview` de PostHog (que solo traen el pathname) por producto.
 */
function extractProductIdFromProductPathname(pathname) {
  if (typeof pathname !== "string") return null;
  const match = pathname.match(/^\/producto\/([^/?#]+)/);
  return match ? match[1] : null;
}

/**
 * Combina los conteos de vistas/agregados-al-carrito por producto (PostHog) con
 * las ventas/ingresos reales por producto (items de órdenes pagadas en
 * Firestore, fuente de verdad — ver MRK-012) en una sola tabla por producto.
 *
 * @param {Array<{productId: string|null, event: string, total: number}>} eventRows
 * @param {Array<{productId: string, productName: string, quantity: number, totalPrice: number}>} paidOrderItems
 * @param {Map<string, string>} productNameById nombres de producto (desde Firestore) para productos solo vistos, sin ventas en el rango
 * @returns {Array<{productId: string, productName: string, views: number, addToCart: number, sales: number, revenue: number}>} ordenado por ingresos desc
 */
function buildProductBreakdown(eventRows, paidOrderItems, productNameById) {
  const rowsByProduct = new Map();

  const getRow = (productId, fallbackName) => {
    if (!rowsByProduct.has(productId)) {
      rowsByProduct.set(productId, {
        productId,
        productName:
          productNameById.get(productId) || fallbackName || productId,
        views: 0,
        addToCart: 0,
        sales: 0,
        revenue: 0,
      });
    }
    return rowsByProduct.get(productId);
  };

  for (const { productId, event, total } of eventRows) {
    if (!productId) continue;
    const row = getRow(productId);
    const count = toSafeNumber(total, 0);
    if (event === "$pageview") row.views += count;
    if (event === "agregar_al_carrito") row.addToCart += count;
  }

  for (const item of paidOrderItems) {
    if (!item.productId) continue;
    const row = getRow(item.productId, item.productName);
    row.sales += toSafeNumber(item.quantity, 0);
    row.revenue += toSafeNumber(item.totalPrice, 0);
  }

  return Array.from(rowsByProduct.values()).sort(
    (a, b) => b.revenue - a.revenue || b.views - a.views,
  );
}

/**
 * % de visitantes únicos que terminan con una compra aprobada, en el mismo
 * rango de fechas. 0 si no hubo visitantes (evita división entre cero).
 */
function computeConversionRate(completedOrders, uniqueVisitors) {
  const orders = toSafeNumber(completedOrders, 0);
  const visitors = toSafeNumber(uniqueVisitors, 0);
  if (visitors <= 0) return 0;
  return orders / visitors;
}

module.exports = {
  extractProductIdFromProductPathname,
  buildProductBreakdown,
  computeConversionRate,
};
