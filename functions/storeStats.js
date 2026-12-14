const toSafeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// Ciudad de México está fija en UTC-6 desde 2022 (sin horario de verano).
const STORE_UTC_OFFSET = "-06:00";
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Límites de un rango de fechas `YYYY-MM-DD` según el día de la tienda.
 */
function buildDateRange(from, to) {
  return {
    start: new Date(`${from}T00:00:00.000${STORE_UTC_OFFSET}`),
    end: new Date(`${to}T23:59:59.999${STORE_UTC_OFFSET}`),
  };
}

function buildHogQLDateFilter(from, to) {
  const { start, end } = buildDateRange(from, to);
  const toHogQL = (date) =>
    `toDateTime('${date.toISOString().replace(".000Z", "Z")}')`;
  const nextDayStart = new Date(end.getTime() + 1);

  return `timestamp >= ${toHogQL(start)} AND timestamp < ${toHogQL(nextDayStart)}`;
}

/**
 * Personas distintas entre las órdenes pagadas, para compararlas contra
 * visitantes (también personas).
 */
function countUniqueBuyers(orders) {
  const userIds = new Set();
  let anonymous = 0;
  for (const { userId } of orders) {
    if (userId) userIds.add(userId);
    else anonymous += 1;
  }
  return userIds.size + anonymous;
}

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
 * rango de fechas. El primer argumento son compradores distintos. 0 si no hubo visitantes (evita división entre cero).
 */
function computeConversionRate(uniqueBuyers, uniqueVisitors) {
  const buyers = toSafeNumber(uniqueBuyers, 0);
  const visitors = toSafeNumber(uniqueVisitors, 0);
  if (visitors <= 0) return 0;
  return buyers / visitors;
}

module.exports = {
  extractProductIdFromProductPathname,
  buildProductBreakdown,
  computeConversionRate,
  countUniqueBuyers,
  buildDateRange,
  buildHogQLDateFilter,
};
