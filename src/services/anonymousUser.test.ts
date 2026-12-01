import test from "node:test";
import assert from "node:assert/strict";
import { Timestamp } from "firebase/firestore";
import { buildAnonymousUser } from "./anonymousUser.ts";

test("builds a synthetic guest user from just a uid", () => {
  const now = Timestamp.fromMillis(0);
  const user = buildAnonymousUser("anon-uid-123", now);

  assert.equal(user.uid, "anon-uid-123");
  assert.equal(user.email, "");
  assert.equal(user.displayName, "Invitado");
  assert.equal(user.photoURL, "");
  assert.equal(user.role, "customer");
  assert.equal(user.createdAt, now);
  assert.equal(user.lastLogin, now);
});

test("defaults the timestamp to now when not provided", () => {
  const before = Timestamp.now().toMillis();
  const user = buildAnonymousUser("anon-uid-456");
  const after = Timestamp.now().toMillis();

  assert.ok(user.createdAt.toMillis() >= before);
  assert.ok(user.createdAt.toMillis() <= after);
  assert.equal(user.createdAt, user.lastLogin);
});
