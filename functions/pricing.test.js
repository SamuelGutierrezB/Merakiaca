const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateValidatedOrderItems,
  buildOrderAmounts,
} = require("./pricing");

function makeProduct({
  id = "prod-1",
  basePrice = 100,
  fabrics = [{ id: "fab-1", priceModifier: 0 }],
  isActive = true,
} = {}) {
  return { id, basePrice, fabrics, isActive };
}

test("computes unit price from product basePrice + fabric priceModifier, ignoring client unitPrice", () => {
  const productsById = new Map([
    ["prod-1", makeProduct({ basePrice: 250, fabrics: [{ id: "fab-1", priceModifier: 20 }] })],
  ]);
  const items = [
    { productId: "prod-1", fabricId: "fab-1", quantity: 2, unitPrice: 0.01 },
  ];

  const result = calculateValidatedOrderItems(items, productsById);

  assert.equal(result.items[0].unitPrice, 270);
  assert.equal(result.items[0].totalPrice, 540);
  assert.equal(result.subtotal, 540);
});

test("sums totalPrice across multiple items into subtotal", () => {
  const productsById = new Map([
    ["prod-1", makeProduct({ id: "prod-1", basePrice: 100 })],
    ["prod-2", makeProduct({ id: "prod-2", basePrice: 50, fabrics: [{ id: "fab-2", priceModifier: 5 }] })],
  ]);
  const items = [
    { productId: "prod-1", fabricId: "fab-1", quantity: 1, unitPrice: 999 },
    { productId: "prod-2", fabricId: "fab-2", quantity: 3, unitPrice: 999 },
  ];

  const result = calculateValidatedOrderItems(items, productsById);

  // prod-1: 100 * 1 = 100; prod-2: 55 * 3 = 165; subtotal = 265
  assert.equal(result.subtotal, 265);
});

test("throws when the order references a product that does not exist", () => {
  const productsById = new Map();
  const items = [{ productId: "ghost", fabricId: "fab-1", quantity: 1, unitPrice: 1 }];

  assert.throws(
    () => calculateValidatedOrderItems(items, productsById),
    /product not found/i,
  );
});

test("throws when the order references a fabric that does not exist on the product", () => {
  const productsById = new Map([["prod-1", makeProduct()]]);
  const items = [{ productId: "prod-1", fabricId: "ghost-fabric", quantity: 1, unitPrice: 1 }];

  assert.throws(
    () => calculateValidatedOrderItems(items, productsById),
    /fabric not found/i,
  );
});

test("throws when quantity is not a positive integer", () => {
  const productsById = new Map([["prod-1", makeProduct()]]);
  const items = [{ productId: "prod-1", fabricId: "fab-1", quantity: 0, unitPrice: 1 }];

  assert.throws(
    () => calculateValidatedOrderItems(items, productsById),
    /quantity/i,
  );
});

test("throws when order has no items", () => {
  assert.throws(
    () => calculateValidatedOrderItems([], new Map()),
    /no valid items/i,
  );
});

test("rounds unit price and totalPrice to 2 decimals", () => {
  const productsById = new Map([
    ["prod-1", makeProduct({ basePrice: 33.333, fabrics: [{ id: "fab-1", priceModifier: 0.001 }] })],
  ]);
  const items = [{ productId: "prod-1", fabricId: "fab-1", quantity: 3, unitPrice: 1 }];

  const result = calculateValidatedOrderItems(items, productsById);

  assert.equal(result.items[0].unitPrice, 33.33);
  assert.equal(result.items[0].totalPrice, 99.99);
});

// MRK-025: la promo navideña cobraba el precio completo del catálogo ($110) en
// vez del precio de paquete ($90) porque el backend no sabía de la promo.
const PROMO_PRODUCT_ID = "ehZE60LvzBWD5hfEeJEC";
const PROMO_FABRIC_ID = "fabric_1784252092997_uauozqymn";

function makePromoProduct() {
  return makeProduct({
    id: PROMO_PRODUCT_ID,
    basePrice: 90,
    fabrics: [{ id: PROMO_FABRIC_ID, priceModifier: 20 }], // precio real $110/u
  });
}

test("charges the $90 bundle price for a complete 5-piece promo order", () => {
  const productsById = new Map([[PROMO_PRODUCT_ID, makePromoProduct()]]);
  const items = Array.from({ length: 5 }, () => ({
    productId: PROMO_PRODUCT_ID,
    fabricId: PROMO_FABRIC_ID,
    quantity: 1,
    unitPrice: 999,
  }));

  const result = calculateValidatedOrderItems(items, productsById);

  assert.equal(result.subtotal, 450);
  assert.ok(result.items.every((item) => item.unitPrice === 90));
});

test("charges full catalog price when the promo bundle is incomplete (e.g. only 3 pieces)", () => {
  const productsById = new Map([[PROMO_PRODUCT_ID, makePromoProduct()]]);
  const items = Array.from({ length: 3 }, () => ({
    productId: PROMO_PRODUCT_ID,
    fabricId: PROMO_FABRIC_ID,
    quantity: 1,
    unitPrice: 90,
  }));

  const result = calculateValidatedOrderItems(items, productsById);

  assert.equal(result.subtotal, 330); // 3 * 110, no se otorga el descuento
});

test("charges full catalog price for a non-promo fabric of the same product", () => {
  const productsById = new Map([[PROMO_PRODUCT_ID, makePromoProduct()]]);
  const items = Array.from({ length: 5 }, () => ({
    productId: PROMO_PRODUCT_ID,
    fabricId: "non-promo-fabric",
    quantity: 1,
    unitPrice: 90,
  }));
  productsById.get(PROMO_PRODUCT_ID).fabrics.push({
    id: "non-promo-fabric",
    priceModifier: 20,
  });

  const result = calculateValidatedOrderItems(items, productsById);

  assert.equal(result.subtotal, 550); // 5 * 110, tela fuera de la lista de la promo
});

const catalog = () =>
  new Map([["prod-1", makeProduct({ basePrice: 100 })]]);

const deliveryOrder = (overrides = {}) => ({
  items: [
    { productId: "prod-1", productName: "Cojín", fabricId: "fab-1", quantity: 2, unitPrice: 1, totalPrice: 2 },
  ],
  subtotal: 2,
  shipping: 0,
  tax: -5,
  total: 999999,
  shippingAddress: { street: "Av. Siempre Viva 1" },
  ...overrides,
});

test("buildOrderAmounts replaces every client amount with catalog prices and real shipping", () => {
  const amounts = buildOrderAmounts(deliveryOrder(), catalog());

  assert.equal(amounts.subtotal, 200);
  assert.equal(amounts.shipping, 150);
  assert.equal(amounts.tax, 0);
  assert.equal(amounts.total, 350);
  assert.equal(amounts.items[0].unitPrice, 100);
  assert.equal(amounts.items[0].totalPrice, 200);
});

test("buildOrderAmounts keeps the descriptive fields of each item", () => {
  const amounts = buildOrderAmounts(deliveryOrder(), catalog());

  assert.equal(amounts.items[0].productName, "Cojín");
});

test("buildOrderAmounts charges no shipping for branch pickup", () => {
  const order = deliveryOrder({
    shippingAddress: { street: "Recolección en sucursal - oblatos" },
  });

  assert.equal(buildOrderAmounts(order, catalog()).total, 200);
});

test("buildOrderAmounts charges shipping when the address is missing", () => {
  const order = deliveryOrder({ shippingAddress: undefined });

  assert.equal(buildOrderAmounts(order, catalog()).shipping, 150);
});
