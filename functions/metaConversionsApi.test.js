const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {
  hashCustomerField,
  hashPhoneNumber,
  buildPurchaseEventPayload,
} = require("./metaConversionsApi");

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

test("hashCustomerField trims and lowercases before hashing (Meta normalization)", () => {
  const expected = sha256("test@example.com");
  assert.equal(hashCustomerField("  TEST@Example.com  "), expected);
});

test("hashCustomerField returns null for empty/missing values", () => {
  assert.equal(hashCustomerField(""), null);
  assert.equal(hashCustomerField("   "), null);
  assert.equal(hashCustomerField(undefined), null);
  assert.equal(hashCustomerField(null), null);
});

test("hashPhoneNumber strips non-digit characters before hashing", () => {
  const expected = sha256("5215512345678");
  assert.equal(hashPhoneNumber("+52 1 55-1234-5678"), expected);
});

test("hashPhoneNumber returns null when there are no digits", () => {
  assert.equal(hashPhoneNumber("n/a"), null);
  assert.equal(hashPhoneNumber(undefined), null);
});

test("buildPurchaseEventPayload uses order.total as the Purchase value, in MXN", () => {
  const payload = buildPurchaseEventPayload({
    orderId: "order-123",
    total: 450.5,
  });

  assert.equal(payload.data.length, 1);
  const event = payload.data[0];
  assert.equal(event.event_name, "Purchase");
  assert.equal(event.event_id, "purchase_order-123");
  assert.equal(event.action_source, "website");
  assert.deepEqual(event.custom_data, {
    currency: "MXN",
    value: 450.5,
    content_ids: ["order-123"],
  });
});

test("buildPurchaseEventPayload omits em/ph when no phone or email is available", () => {
  const payload = buildPurchaseEventPayload({ orderId: "order-1", total: 100 });
  assert.deepEqual(payload.data[0].user_data, {});
});

test("buildPurchaseEventPayload includes hashed phone when shippingAddress.phone is available", () => {
  const payload = buildPurchaseEventPayload({
    orderId: "order-1",
    total: 100,
    phone: "555-123-4567",
  });
  assert.deepEqual(payload.data[0].user_data, {
    ph: [sha256("5551234567")],
  });
});

test("buildPurchaseEventPayload generates a stable event_id per order (dedup-safe on retries)", () => {
  const first = buildPurchaseEventPayload({ orderId: "order-9", total: 10 });
  const second = buildPurchaseEventPayload({ orderId: "order-9", total: 10 });
  assert.equal(first.data[0].event_id, second.data[0].event_id);
});
