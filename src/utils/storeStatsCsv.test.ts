import test from "node:test";
import assert from "node:assert/strict";
import { buildStoreStatsSummaryCsv, buildProductStatsCsv } from "./storeStatsCsv.ts";
import type { CartConversionReport, ProductStatsRow } from "../services/cartConversionReport.service.ts";

const BOM_RE = new RegExp(String.fromCharCode(0xfeff));

function makeReport(overrides: Partial<CartConversionReport> = {}): CartConversionReport {
  return {
    from: "2026-12-01",
    to: "2026-12-11",
    productViews: 120,
    addToCart: 30,
    proceedToCheckout: 10,
    completedOrders: 5,
    uniqueBuyers: 4,
    uniqueVisitors: 200,
    totalRevenue: 4500.5,
    conversionRate: 0.025,
    productBreakdown: [],
    ...overrides,
  };
}

test("buildStoreStatsSummaryCsv includes every metric with the date range", () => {
  const csv = buildStoreStatsSummaryCsv(makeReport());
  const lines = csv.replace(BOM_RE, "").split("\n");

  assert.equal(lines[0], "Métrica,Valor");
  assert.ok(lines.includes("Rango de fechas,2026-12-01 a 2026-12-11"));
  assert.ok(lines.includes("Visitantes únicos,200"));
  assert.ok(lines.includes("Personas que vieron un producto,120"));
  assert.ok(lines.includes("Personas que agregaron al carrito,30"));
  assert.ok(lines.includes("Personas que fueron a pagar,10"));
  assert.ok(lines.includes("Personas que compraron,4"));
  assert.ok(lines.includes("Pedidos pagados,5"));
  assert.ok(lines.includes("Importe total de ventas,4500.50"));
  assert.ok(lines.includes("% de visitantes que compran,2.50"));
});

test("buildStoreStatsSummaryCsv starts with a UTF-8 BOM", () => {
  const csv = buildStoreStatsSummaryCsv(makeReport());
  assert.equal(csv.charCodeAt(0), 0xfeff);
});

test("buildProductStatsCsv includes a header row and one row per product", () => {
  const rows: ProductStatsRow[] = [
    {
      productId: "p1",
      productName: "Cojín, de Mano",
      views: 50,
      addToCart: 10,
      sales: 4,
      revenue: 360,
    },
  ];
  const csv = buildProductStatsCsv(rows);
  const lines = csv.replace(BOM_RE, "").split("\n");

  assert.equal(lines[0], "Producto,Vistas,Agregados al carrito,Unidades vendidas,Ingresos");
  assert.equal(lines[1], '"Cojín, de Mano",50,10,4,360.00');
});

test("buildProductStatsCsv starts with a UTF-8 BOM", () => {
  const csv = buildProductStatsCsv([]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
});
