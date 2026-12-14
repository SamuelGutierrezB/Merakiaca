import test from "node:test";
import assert from "node:assert/strict";
import { isFirstApproval } from "./paymentApproval";

test("primera aprobación de una orden pendiente", () => {
  assert.equal(isFirstApproval({ paymentStatus: "pending" }, "approved"), true);
});

test("ya aprobada, o aprobada antes y luego rechazada: no cuenta otra vez", () => {
  assert.equal(isFirstApproval({ paymentStatus: "approved" }, "approved"), false);
  assert.equal(
    isFirstApproval({ paymentStatus: "rejected", paymentApprovedAt: {} }, "approved"),
    false,
  );
});

test("un estado que no es aprobado nunca descuenta", () => {
  assert.equal(isFirstApproval({ paymentStatus: "pending" }, "rejected"), false);
});
