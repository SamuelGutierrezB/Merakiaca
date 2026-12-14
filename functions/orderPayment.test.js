const test = require("node:test");
const assert = require("node:assert/strict");
const { runPaymentTransaction } = require("./orderPayment");

const orderRef = { path: "orders/o1" };

// Firestore vuelve a ejecutar el callback cuando otra escritura toca un documento
// leído. Cada elemento de `reads` es la orden que ve un intento; solo cuentan las
// escrituras del último.
function makeDb(reads, products = {}) {
  const writes = new Map();
  return {
    writes,
    collection: (name) => ({ doc: (id) => ({ path: `${name}/${id}` }) }),
    async runTransaction(callback) {
      let result;
      for (const order of reads) {
        writes.clear();
        result = await callback({
          get: async (ref) => {
            assert.equal(writes.size, 0, "Firestore exige leer todo antes de escribir");
            const data = ref === orderRef ? order : products[ref.path];
            return { exists: Boolean(data), data: () => data };
          },
          update: (ref, data) => writes.set(ref.path, data),
        });
      }
      return result;
    },
  };
}

const products = () => ({
  "products/p1": {
    fabrics: [
      { id: "f1", stock: 5 },
      { id: "f2", stock: 3 },
    ],
  },
});
const pending = {
  paymentStatus: "pending",
  status: "pending",
  items: [
    { productId: "p1", fabricId: "f1", quantity: 2 },
    { productId: "p1", fabricId: "f2", quantity: 1 },
  ],
};
const approved = {
  ...pending,
  paymentStatus: "approved",
  status: "processing",
  paymentApprovedAt: {},
};
const update = { paymentStatus: "approved" };
const stockOf = (db) => db.writes.get("products/p1")?.fabrics.map((fabric) => fabric.stock);

test("primer pago aprobado: marca la orden y descuenta en la misma transacción", async () => {
  const db = makeDb([pending], products());

  const result = await runPaymentTransaction(db, orderRef, update);

  assert.equal(db.writes.get("orders/o1").paymentStatus, "approved");
  assert.deepEqual(stockOf(db), [3, 2]);
  assert.equal(result.stockReduced, true);
  assert.equal(result.paymentStatusChanged, true);
});

test("reintento tras otro webhook: no descuenta ni notifica otra vez", async () => {
  const db = makeDb([pending, approved], products());

  const result = await runPaymentTransaction(db, orderRef, update);

  assert.equal(stockOf(db), undefined);
  assert.equal(result.stockReduced, false);
  assert.equal(result.paymentStatusChanged, false);
});

test("orden borrada: lo dice sin lanzar ni escribir", async () => {
  const db = makeDb([undefined], products());

  const result = await runPaymentTransaction(db, orderRef, update);

  assert.equal(result.orderMissing, true);
  assert.equal(db.writes.size, 0);
});

test("producto borrado: el pago se marca igual", async () => {
  const db = makeDb([pending], {});

  const result = await runPaymentTransaction(db, orderRef, update);

  assert.equal(db.writes.get("orders/o1").paymentStatus, "approved");
  assert.equal(result.paymentStatusChanged, true);
});
