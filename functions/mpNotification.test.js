const test = require("node:test");
const assert = require("node:assert/strict");
const { extractPaymentIdFromNotification } = require("./mpNotification");

const request = (query = {}, body = {}) => ({ query, body });

test("aviso de pago por query (topic o type): devuelve el id", () => {
  assert.equal(extractPaymentIdFromNotification(request({ topic: "payment", id: "11" })), "11");
  assert.equal(extractPaymentIdFromNotification(request({ type: "payment", "data.id": "12" })), "12");
});

test("aviso de pago por body: devuelve el id", () => {
  assert.equal(extractPaymentIdFromNotification(request({}, { type: "payment", data: { id: 13 } })), "13");
  assert.equal(
    extractPaymentIdFromNotification(request({}, { resource: "https://api.mercadolibre.com/collections/payments/14" })),
    "14",
  );
});

test("merchant_order no es un pago: se ignora", () => {
  assert.equal(extractPaymentIdFromNotification(request({ topic: "merchant_order", id: "46973" })), null);
  assert.equal(
    extractPaymentIdFromNotification(request({}, { topic: "merchant_order", resource: "https://api.mercadolibre.com/merchant_orders/46973" })),
    null,
  );
});

test("sin id: null", () => {
  assert.equal(extractPaymentIdFromNotification(request()), null);
});
