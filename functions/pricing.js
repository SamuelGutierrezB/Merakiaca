const toSafeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const round2 = (value) => Math.round(value * 100) / 100;

// Promoción navideña "5 antifaces por $450" (ver MRK-019). Debe mantenerse igual
// a src/config/christmasPromo.ts — no se puede importar directo porque functions/
// corre como paquete CommonJS separado del frontend.
const PROMO_PRODUCT_ID = "ehZE60LvzBWD5hfEeJEC";
const PROMO_FABRIC_IDS = new Set([
  "fabric_1782091035751_mzozie0hk",
  "fabric_1782092988558_td3ecbjll",
  "fabric_1782093055495_ip6k639s5",
  "fabric_1784251263168_5trgor78c",
  "fabric_1784252092997_uauozqymn",
  "fabric_1784252354544_69wdyagbw",
]);
const PROMO_BUNDLE_SIZE = 5;
const PROMO_UNIT_PRICE = 450 / PROMO_BUNDLE_SIZE;
const PROMO_END_DATE = new Date("2026-12-22T05:59:59.999Z");

// Debe mantenerse igual a src/config/shipping.ts y al prefijo que arma Checkout.
const SHIPPING_COST = 150;
const PICKUP_STREET_PREFIX = "Recolección en sucursal - ";

const isPromoEligibleItem = (item) =>
  item.productId === PROMO_PRODUCT_ID && PROMO_FABRIC_IDS.has(item.fabricId);

/**
 * Recalcula precios de una orden a partir del catalogo real (products), ignorando
 * cualquier unitPrice/total que haya mandado el cliente. Esta es la unica fuente de
 * verdad para lo que se le cobra a un cliente via Mercado Pago (ver MRK-012).
 *
 * Caso especial: la promo navideña de MRK-019 cobra un precio fijo por unidad
 * ($90) solo cuando el pedido trae el paquete completo de 5 piezas elegibles y
 * la promo sigue vigente — nunca se confia en el unitPrice que manda el cliente,
 * solo se reconoce la regla de negocio del paquete completo.
 *
 * @param {Array<{productId: string, fabricId: string, quantity: number}>} items
 * @param {Map<string, {basePrice: number, fabrics: Array<{id: string, priceModifier: number}>}>} productsById
 * @returns {{items: Array<{productId: string, fabricId: string, quantity: number, unitPrice: number, totalPrice: number}>, subtotal: number}}
 */
function calculateValidatedOrderItems(items, productsById) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Order has no valid items");
  }

  const promoEligibleUnits = items.reduce((count, item) => {
    if (!isPromoEligibleItem(item)) {
      return count;
    }
    return count + toSafeNumber(item.quantity, 0);
  }, 0);

  const promoApplies =
    new Date() <= PROMO_END_DATE &&
    promoEligibleUnits > 0 &&
    promoEligibleUnits % PROMO_BUNDLE_SIZE === 0;

  const validatedItems = items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product) {
      throw new Error(`Product not found: ${item.productId}`);
    }

    const fabric = (product.fabrics || []).find((f) => f.id === item.fabricId);
    if (!fabric) {
      throw new Error(`Fabric not found: ${item.fabricId} (product ${item.productId})`);
    }

    const quantity = toSafeNumber(item.quantity, 0);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error(`Invalid quantity for product ${item.productId}: ${item.quantity}`);
    }

    const unitPrice =
      promoApplies && isPromoEligibleItem(item)
        ? round2(PROMO_UNIT_PRICE)
        : round2(
            toSafeNumber(product.basePrice, 0) + toSafeNumber(fabric.priceModifier, 0),
          );
    const totalPrice = round2(unitPrice * quantity);

    return {
      productId: item.productId,
      fabricId: item.fabricId,
      quantity,
      unitPrice,
      totalPrice,
    };
  });

  const subtotal = round2(
    validatedItems.reduce((sum, item) => sum + item.totalPrice, 0),
  );

  return { items: validatedItems, subtotal };
}

/**
 * Montos definitivos de una orden. Nada de lo que escribió el navegador sobre
 * dinero se conserva: precios del catálogo, envío según la entrega, sin impuestos.
 */
function buildOrderAmounts(order, productsById) {
  const { items, subtotal } = calculateValidatedOrderItems(
    order.items,
    productsById,
  );
  const street = order.shippingAddress?.street;
  const isPickup =
    typeof street === "string" && street.startsWith(PICKUP_STREET_PREFIX);
  const shipping = isPickup ? 0 : SHIPPING_COST;
  const tax = 0;

  return {
    items: items.map((item, index) => ({ ...order.items[index], ...item })),
    subtotal,
    shipping,
    tax,
    total: round2(subtotal + shipping + tax),
  };
}

module.exports = { calculateValidatedOrderItems, buildOrderAmounts };
