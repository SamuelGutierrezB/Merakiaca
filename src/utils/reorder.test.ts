import test from "node:test";
import assert from "node:assert/strict";
import { buildReorderCartItems } from "./reorder.ts";
import type { Product } from "../types/product.types.ts";
import type { OrderItem } from "../types/order.types.ts";

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    name: "Cojín de lavanda",
    description: "",
    basePrice: 300,
    category: "cojines",
    mainImage: "main.jpg",
    images: [],
    fabrics: [{ id: "f1", name: "Azul", imageUrl: "azul.jpg", priceModifier: 20, stock: 5 }],
    createdAt: null as never,
    updatedAt: null as never,
    isActive: true,
    ...overrides,
  };
}

function makeOrderItem(overrides: Partial<OrderItem> = {}): OrderItem {
  return {
    productId: "p1",
    productName: "Cojín de lavanda",
    fabricId: "f1",
    fabricName: "Azul",
    quantity: 2,
    unitPrice: 320,
    totalPrice: 640,
    ...overrides,
  };
}

test("rebuilds a cart item using current catalog price and image, not historical data", () => {
  const products = new Map([["p1", makeProduct()]]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem()], products);

  assert.equal(skipped.length, 0);
  assert.equal(cartItems.length, 1);
  assert.deepEqual(cartItems[0], {
    productId: "p1",
    productName: "Cojín de lavanda",
    productImage: "azul.jpg",
    fabricId: "f1",
    fabricName: "Azul",
    priceAtAdd: 320,
    quantity: 2,
  });
});

test("skips an item whose product no longer exists", () => {
  const products = new Map<string, Product | null>([["p1", null]]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem()], products);

  assert.equal(cartItems.length, 0);
  assert.deepEqual(skipped, ["Cojín de lavanda"]);
});

test("skips an item whose product is now inactive", () => {
  const products = new Map([["p1", makeProduct({ isActive: false })]]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem()], products);

  assert.equal(cartItems.length, 0);
  assert.deepEqual(skipped, ["Cojín de lavanda"]);
});

test("skips an item whose fabric no longer exists on the product", () => {
  const products = new Map([["p1", makeProduct({ fabrics: [] })]]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem()], products);

  assert.equal(cartItems.length, 0);
  assert.deepEqual(skipped, ["Cojín de lavanda (Azul)"]);
});

test("skips an item whose fabric is out of stock", () => {
  const products = new Map([
    ["p1", makeProduct({ fabrics: [{ id: "f1", name: "Azul", imageUrl: "azul.jpg", priceModifier: 20, stock: 0 }] })],
  ]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem()], products);

  assert.equal(cartItems.length, 0);
  assert.deepEqual(skipped, ["Cojín de lavanda (Azul)"]);
});

test("caps quantity to available stock when the order asked for more than is left", () => {
  const products = new Map([
    ["p1", makeProduct({ fabrics: [{ id: "f1", name: "Azul", imageUrl: "azul.jpg", priceModifier: 20, stock: 1 }] })],
  ]);
  const { cartItems, skipped } = buildReorderCartItems([makeOrderItem({ quantity: 2 })], products);

  assert.equal(skipped.length, 0);
  assert.equal(cartItems[0].quantity, 1);
});

test("handles multiple order items, mixing valid and skipped ones", () => {
  const products = new Map([["p1", makeProduct()]]);
  const orderItems = [makeOrderItem(), makeOrderItem({ productId: "p2", productName: "Cojín de rosas" })];

  const { cartItems, skipped } = buildReorderCartItems(orderItems, products);

  assert.equal(cartItems.length, 1);
  assert.deepEqual(skipped, ["Cojín de rosas"]);
});
