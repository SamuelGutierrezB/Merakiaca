const test = require("node:test");
const assert = require("node:assert/strict");
const { runPaymentTransaction } = require("./orderPayment");

// Firestore vuelve a ejecutar el callback cuando otra escritura toca el mismo
// documento. Cada elemento de `reads` es lo que ve un intento; solo cuenta el
// último.
function makeDb(reads) {
  const writes = [];
  return {
    writes,
    async runTransaction(callback) {
      let result;
      for (const order of reads) {
        writes.length = 0;
        result = await callback({
          get: async () => ({ exists: true, data: () => order }),
          update: (_ref, data) => writes.push(data),
        });
      }
      return result;
    },
  };
}

const pending = {
  paymentStatus: "pending",
  status: "pending",
  items: [{ productId: "p1", fabricId: "f1", quantity: 1 }],
};
const approved = {
  ...pending,
  paymentStatus: "approved",
  status: "processing",
  paymentApprovedAt: {},
};
const update = { paymentStatus: "approved" };

test("primer pago aprobado: descuenta stock y notifica", async () => {
  const result = await runPaymentTransaction(makeDb([pending]), {}, update);

  assert.equal(result.shouldReduceStock, true);
  assert.equal(result.paymentStatusChanged, true);
  assert.deepEqual(result.orderItems, pending.items);
});

test("reintento tras otro webhook: no descuenta ni notifica otra vez", async () => {
  const db = makeDb([pending, approved]);

  const result = await runPaymentTransaction(db, {}, update);

  assert.equal(result.shouldReduceStock, false);
  assert.equal(result.paymentStatusChanged, false);
  assert.deepEqual(result.orderItems, []);
});
