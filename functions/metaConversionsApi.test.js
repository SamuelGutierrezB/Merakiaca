const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {
  hashCustomerField,
  hashPhoneNumber,
  buildPurchaseEventPayload,
  sendPurchaseEvent,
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
    items: [
      { productId: "p1" },
      { productId: "p2" },
      { productId: "p1" },
    ],
  });

  assert.equal(payload.data.length, 1);
  const event = payload.data[0];
  assert.equal(event.event_name, "Purchase");
  assert.equal(event.event_id, "purchase_order-123");
  assert.equal(event.action_source, "website");
  assert.deepEqual(event.custom_data, {
    currency: "MXN",
    value: 450.5,
    content_type: "product",
    content_ids: ["p1", "p2"],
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
    ph: [sha256("525551234567")],
  });
});

test("buildPurchaseEventPayload generates a stable event_id per order (dedup-safe on retries)", () => {
  const first = buildPurchaseEventPayload({ orderId: "order-9", total: 10 });
  const second = buildPurchaseEventPayload({ orderId: "order-9", total: 10 });
  assert.equal(first.data[0].event_id, second.data[0].event_id);
});

test("hashPhoneNumber keeps a number that already carries the 52 country code", () => {
  assert.equal(hashPhoneNumber("+52 555 123 4567"), sha256("525551234567"));
});

test("sendPurchaseEvent sends the order email, phone and browser user agent", async () => {
  const calls = [];
  await sendPurchaseEvent({
    orderId: "order-5",
    order: {
      total: 200,
      items: [{ productId: "p1" }],
      customerEmail: "Cliente@Example.com",
      shippingAddress: { phone: "5551234567" },
      metaClientUserAgent: "Mozilla/5.0 test",
    },
    pixelId: "123",
    accessToken: "tok",
    fetchImpl: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) });
      return { ok: true };
    },
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body.data[0].user_data, {
    em: [sha256("cliente@example.com")],
    ph: [sha256("525551234567")],
    client_user_agent: "Mozilla/5.0 test",
  });
  assert.equal(calls[0].body.data[0].custom_data.value, 200);
});

test("sendPurchaseEvent does nothing when the pixel or token is missing", async () => {
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return { ok: true };
  };
  await sendPurchaseEvent({ orderId: "o", order: {}, pixelId: "", accessToken: "t", fetchImpl });
  await sendPurchaseEvent({ orderId: "o", order: {}, pixelId: "1", accessToken: "", fetchImpl });
  assert.equal(called, false);
});

test("sendPurchaseEvent throws when Meta rejects the event", async () => {
  await assert.rejects(
    sendPurchaseEvent({
      orderId: "o",
      order: { total: 1 },
      pixelId: "1",
      accessToken: "t",
      fetchImpl: async () => ({ ok: false, status: 400, text: async () => "bad" }),
    }),
    /400.*bad/,
  );
});
