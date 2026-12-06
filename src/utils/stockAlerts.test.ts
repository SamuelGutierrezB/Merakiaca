import test from "node:test";
import assert from "node:assert/strict";
import { hasLowStockFabric } from "./stockAlerts.ts";
import type { FabricOption } from "../types/product.types.ts";

function makeFabric(stock: number): FabricOption {
  return {
    id: `fab-${stock}-${Math.random()}`,
    name: "Tela",
    imageUrl: "",
    priceModifier: 0,
    stock,
  };
}

test("returns true when at least one fabric is low but not zero", () => {
  assert.equal(hasLowStockFabric([makeFabric(20), makeFabric(2)]), true);
});

test("returns false when all fabrics are well stocked", () => {
  assert.equal(hasLowStockFabric([makeFabric(20), makeFabric(15)]), false);
});

test("returns false when a fabric is already at zero (that's 'agotado', not 'bajo')", () => {
  assert.equal(hasLowStockFabric([makeFabric(20), makeFabric(0)]), false);
});

test("returns false for an empty or undefined fabrics list", () => {
  assert.equal(hasLowStockFabric([]), false);
  assert.equal(hasLowStockFabric(undefined), false);
});

test("respects a custom threshold", () => {
  assert.equal(hasLowStockFabric([makeFabric(5)], 10), true);
  assert.equal(hasLowStockFabric([makeFabric(5)], 3), false);
});
