import test from "node:test";
import assert from "node:assert/strict";
import { buildClickZonesCsv, zoneLabel } from "./clickZonesCsv.ts";

const BOM_RE = new RegExp(String.fromCharCode(0xfeff));

test("zoneLabel returns a human-readable label for known zones", () => {
  assert.equal(zoneLabel("product_card"), "Tarjeta de producto");
  assert.equal(zoneLabel("nav_home"), "Menú — Inicio");
});

test("zoneLabel falls back to the raw zone for unknown values", () => {
  assert.equal(zoneLabel("algo_nuevo"), "algo_nuevo");
});

test("buildClickZonesCsv includes a header row and one row per entry", () => {
  const csv = buildClickZonesCsv([
    { zone: "product_card", productName: "Cojin para Mano", total: 12 },
    { zone: "nav_home", productName: null, total: 5 },
  ]);
  const lines = csv.replace(BOM_RE, "").split("\n");

  assert.equal(lines[0], "Zona,Producto,Clics");
  assert.equal(lines[1], "Tarjeta de producto,Cojin para Mano,12");
  assert.equal(lines[2], "Menú — Inicio,,5");
});

test("buildClickZonesCsv quotes fields containing commas", () => {
  const csv = buildClickZonesCsv([
    { zone: "product_card", productName: "Cojin, de tira", total: 1 },
  ]);
  const lines = csv.replace(BOM_RE, "").split("\n");

  assert.equal(lines[1], 'Tarjeta de producto,"Cojin, de tira",1');
});

test("buildClickZonesCsv starts with a UTF-8 BOM so Excel shows accents correctly", () => {
  const csv = buildClickZonesCsv([]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
});
