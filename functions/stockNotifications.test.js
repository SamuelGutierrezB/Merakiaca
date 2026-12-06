const test = require("node:test");
const assert = require("node:assert/strict");
const { determineStockNotification } = require("./stockNotifications");

test("returns out_of_stock when stock goes from positive to zero", () => {
  const result = determineStockNotification({ stock: 5 }, { stock: 0 });
  assert.deepEqual(result, { type: "out_of_stock" });
});

test("returns low_stock when crossing the threshold without reaching zero", () => {
  const result = determineStockNotification({ stock: 5 }, { stock: 2 });
  assert.deepEqual(result, { type: "low_stock" });
});

test("returns out_of_stock, not low_stock, when stock drops straight from above the threshold to zero", () => {
  const result = determineStockNotification({ stock: 10 }, { stock: 0 });
  assert.deepEqual(result, { type: "out_of_stock" });
});

test("returns null when stock stays above the threshold", () => {
  const result = determineStockNotification({ stock: 10 }, { stock: 8 });
  assert.equal(result, null);
});

test("returns null when stock was already low and stays low (no new crossing)", () => {
  const result = determineStockNotification({ stock: 2 }, { stock: 1 });
  assert.equal(result, null);
});

test("returns null when stock was already zero and stays zero", () => {
  const result = determineStockNotification({ stock: 0 }, { stock: 0 });
  assert.equal(result, null);
});

test("returns null when stock increases", () => {
  const result = determineStockNotification({ stock: 0 }, { stock: 5 });
  assert.equal(result, null);
});
