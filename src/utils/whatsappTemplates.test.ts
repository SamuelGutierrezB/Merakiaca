import test from "node:test";
import assert from "node:assert/strict";
import {
  getTemplateKeyForOrder,
  buildWhatsAppMessage,
  buildWhatsAppLink,
} from "./whatsappTemplates.ts";
import type { Order } from "../types/order.types.ts";

function fakeTimestamp(isoDate: string) {
  const date = new Date(isoDate);
  return { toDate: () => date } as unknown as Order["createdAt"];
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "order-abcdefgh",
    userId: "user-1",
    items: [],
    subtotal: 100,
    tax: 0,
    shipping: 0,
    total: 100,
    status: "pending",
    paymentStatus: "pending",
    shippingAddress: {
      fullName: "Juan Perez",
      street: "Calle Falsa 123",
      city: "Guadalajara",
      state: "Jalisco",
      zipCode: "44100",
      country: "México",
      phone: "3312345678",
    },
    paymentMethod: "mercadopago",
    createdAt: fakeTimestamp("2026-06-01T12:00:00Z"),
    updatedAt: fakeTimestamp("2026-06-01T12:00:00Z"),
    ...overrides,
  } as Order;
}

test("getTemplateKeyForOrder returns 'received' for a brand new order with no payment history", () => {
  const order = makeOrder({ paymentStatus: "pending", paymentStatusHistory: [] });
  assert.equal(getTemplateKeyForOrder(order), "received");
});

test("getTemplateKeyForOrder returns 'paymentPending' once there's already history and payment is still pending", () => {
  const order = makeOrder({
    paymentStatus: "pending",
    paymentStatusHistory: [
      { paymentStatus: "pending", changedAt: fakeTimestamp("2026-06-01T12:00:00Z") },
      { paymentStatus: "pending", changedAt: fakeTimestamp("2026-06-02T12:00:00Z") },
    ],
  });
  assert.equal(getTemplateKeyForOrder(order), "paymentPending");
});

test("getTemplateKeyForOrder returns 'paymentApproved' once payment is approved, regardless of order status", () => {
  const order = makeOrder({ paymentStatus: "approved", status: "processing" });
  assert.equal(getTemplateKeyForOrder(order), "paymentApproved");
});

test("getTemplateKeyForOrder returns 'delivered' once the order is delivered", () => {
  const order = makeOrder({ paymentStatus: "approved", status: "delivered" });
  assert.equal(getTemplateKeyForOrder(order), "delivered");
});

test("buildWhatsAppMessage includes the order folio in every template", () => {
  const order = makeOrder({ total: 220 });
  for (const key of [
    "received",
    "paymentPending",
    "paymentApproved",
    "delivered",
  ] as const) {
    const message = buildWhatsAppMessage(order, key);
    assert.match(message, /order-ab/);
  }
});

test("buildWhatsAppMessage includes the total in templates that reference payment", () => {
  const order = makeOrder({ total: 220 });
  for (const key of ["received", "paymentPending", "paymentApproved"] as const) {
    assert.match(buildWhatsAppMessage(order, key), /\$220/);
  }
});

test("buildWhatsAppLink builds a wa.me link with the digits-only phone and encoded text", () => {
  const order = makeOrder({
    shippingAddress: {
      ...makeOrder().shippingAddress,
      phone: "33 1234 5678",
    },
  });
  const link = buildWhatsAppLink(order, "received");
  assert.ok(link.startsWith("https://wa.me/3312345678?text="));
});
