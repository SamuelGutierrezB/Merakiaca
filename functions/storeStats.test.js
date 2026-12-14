const test = require("node:test");
const assert = require("node:assert/strict");
const {
  extractProductIdFromProductPathname,
  buildProductBreakdown,
  computeConversionRate,
  countUniqueBuyers,
  buildDateRange,
  buildHogQLDateFilter,
} = require("./storeStats");

test("extractProductIdFromProductPathname extracts the id from a product pathname", () => {
  assert.equal(
    extractProductIdFromProductPathname("/producto/abc123"),
    "abc123",
  );
});

test("extractProductIdFromProductPathname strips query strings and trailing slashes", () => {
  assert.equal(
    extractProductIdFromProductPathname("/producto/abc123?ref=ads"),
    "abc123",
  );
  assert.equal(
    extractProductIdFromProductPathname("/producto/abc123/"),
    "abc123",
  );
});

test("extractProductIdFromProductPathname returns null for non-product pathnames", () => {
  assert.equal(extractProductIdFromProductPathname("/productos"), null);
  assert.equal(extractProductIdFromProductPathname("/"), null);
  assert.equal(extractProductIdFromProductPathname(null), null);
});

test("buildProductBreakdown merges PostHog views/addToCart with Firestore sales/revenue by product", () => {
  const eventRows = [
    { productId: "p1", event: "$pageview", total: 10 },
    { productId: "p1", event: "agregar_al_carrito", total: 3 },
    { productId: "p2", event: "$pageview", total: 5 },
  ];
  const paidOrderItems = [
    { productId: "p1", productName: "Cojín Mano", quantity: 2, totalPrice: 200 },
    { productId: "p3", productName: "Antifaz", quantity: 1, totalPrice: 90 },
  ];
  const productNameById = new Map([
    ["p1", "Cojín Mano"],
    ["p2", "Cojín Pie"],
  ]);

  const result = buildProductBreakdown(
    eventRows,
    paidOrderItems,
    productNameById,
  );
  const byId = new Map(result.map((row) => [row.productId, row]));

  assert.deepEqual(byId.get("p1"), {
    productId: "p1",
    productName: "Cojín Mano",
    views: 10,
    addToCart: 3,
    sales: 2,
    revenue: 200,
  });
  assert.deepEqual(byId.get("p2"), {
    productId: "p2",
    productName: "Cojín Pie",
    views: 5,
    addToCart: 0,
    sales: 0,
    revenue: 0,
  });
  assert.deepEqual(byId.get("p3"), {
    productId: "p3",
    productName: "Antifaz",
    views: 0,
    addToCart: 0,
    sales: 1,
    revenue: 90,
  });
});

test("buildProductBreakdown sorts by revenue descending, then by views", () => {
  const eventRows = [
    { productId: "low-views", event: "$pageview", total: 1 },
    { productId: "high-views", event: "$pageview", total: 100 },
  ];
  const paidOrderItems = [
    { productId: "top-seller", productName: "Top", quantity: 1, totalPrice: 500 },
  ];

  const result = buildProductBreakdown(eventRows, paidOrderItems, new Map());

  assert.deepEqual(
    result.map((row) => row.productId),
    ["top-seller", "high-views", "low-views"],
  );
});

test("buildProductBreakdown ignores rows with no productId", () => {
  const eventRows = [{ productId: null, event: "$pageview", total: 999 }];
  const result = buildProductBreakdown(eventRows, [], new Map());
  assert.deepEqual(result, []);
});

test("computeConversionRate divides completed orders by unique visitors", () => {
  assert.equal(computeConversionRate(5, 100), 0.05);
});

test("computeConversionRate returns 0 when there are no visitors", () => {
  assert.equal(computeConversionRate(5, 0), 0);
});

test("computeConversionRate coerces non-numeric input safely", () => {
  assert.equal(computeConversionRate("3", "30"), 0.1);
  assert.equal(computeConversionRate(undefined, undefined), 0);
});

test("buildDateRange cuts the days at Mexico City midnight, not at UTC midnight", () => {
  const { start, end } = buildDateRange("2026-12-01", "2026-12-02");
  assert.equal(start.toISOString(), "2026-12-01T06:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-03T05:59:59.999Z");
});

test("buildHogQLDateFilter uses the same Mexico City boundaries as Firestore", () => {
  assert.equal(
    buildHogQLDateFilter("2026-12-01", "2026-12-02"),
    "timestamp >= toDateTime('2026-12-01T06:00:00Z') AND timestamp < toDateTime('2026-12-03T06:00:00Z')",
  );
});

test("countUniqueBuyers counts people, not orders", () => {
  assert.equal(
    countUniqueBuyers([{ userId: "a" }, { userId: "a" }, { userId: "b" }]),
    2,
  );
});

test("countUniqueBuyers counts an order without userId as its own buyer", () => {
  assert.equal(countUniqueBuyers([{}, {}, { userId: "a" }]), 3);
});
