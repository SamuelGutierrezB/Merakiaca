import test from "node:test";
import assert from "node:assert/strict";
import { storeDaysAgo } from "./storeDates.ts";

test("storeDaysAgo returns the Mexico City day, not the UTC one", () => {
  const eveningInMexico = new Date("2026-12-14T02:00:00Z");
  assert.equal(storeDaysAgo(0, eveningInMexico), "2026-12-13");
});

test("storeDaysAgo goes back the requested number of days across months", () => {
  assert.equal(storeDaysAgo(7, new Date("2026-12-03T18:00:00Z")), "2026-11-26");
});
