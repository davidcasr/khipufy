// How the graph becomes cords, rows and knots: node --test tests/khipu.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_ROWS, tieKnots } from "../src/lib/khipu.ts";

const node = (id, kind) => ({ id, kind, name: id });
const edge = (src, kind, dst, direct = null, confidence = 0.9) => ({ id: `${src}${kind}${dst}`, src, dst, kind, direct, confidence });
const knows = (nodeId, active, id = "ana", score = 1) => ({ nodeId, active, id, name: id, score });
const nodes = [
  node("shop", "service"), node("legacy", "service"), node("infra", "repo"),
  node("orders", "table"), node("loose", "table"), node("events", "topic"), node("pg", "database"),
  node("checkout", "feature"), node("mail", "external"),
];
const tie = (edges, people = [], risk = new Map(), list = nodes) => tieKnots({ nodes: list, edges, people, risk });
const cord = (khipu, name) => khipu.pendants.find((p) => p.name === name);

test("every service and repo is a cord, and the ones at risk come first", () => {
  const risk = new Map([["shop", "high"], ["infra", "low"], ["legacy", "high"]]);
  const names = (edges) => tie(edges, [], risk).pendants.map((p) => p.name);
  assert.deepEqual(names([]), ["legacy", "shop", "infra"]);
  assert.deepEqual(names([edge("shop", "writes", "orders", true)]), ["shop", "legacy", "infra"]);
});

test("a table that is read and written is one knot, and direct access wins", () => {
  const khipu = tie([edge("legacy", "writes", "orders", false), edge("legacy", "reads", "orders", true), edge("legacy", "owns", "orders")]);
  assert.deepEqual(cord(khipu, "legacy").data.map((k) => [k.name, k.state]), [["orders", "direct"]]);
});

test("owning a table does not hide that it was read without an owner", () => {
  const khipu = tie([edge("shop", "reads", "loose"), edge("shop", "owns", "loose")]);
  assert.deepEqual(cord(khipu, "shop").data.map((k) => k.state), ["no_owner"]);
});

test("a row is data that is shared or reached without its owner, the direct one first", () => {
  const khipu = tie([
    edge("shop", "publishes", "events"), edge("legacy", "consumes", "events"),
    edge("legacy", "reads", "orders", true), edge("shop", "uses", "pg"), edge("shop", "uses", "mail"),
  ]);
  assert.deepEqual(khipu.rows.map((r) => r.name), ["orders", "events"]);
  assert.equal(khipu.hidden, 1);
  assert.deepEqual(cord(khipu, "shop").data.map((k) => k.name), ["events", "pg"]);
});

test("there is a limit of rows", () => {
  const tables = Array.from({ length: MAX_ROWS + 3 }, (_, i) => node(`t${i}`, "table"));
  const khipu = tie(tables.map((t) => edge("legacy", "reads", t.id, true)), [], new Map(), [...nodes, ...tables]);
  assert.equal(khipu.rows.length, MAX_ROWS);
  assert.equal(cord(khipu, "legacy").data.length, MAX_ROWS + 3);
});

test("people count only while active, and nobody known is not the same as nobody active", () => {
  const khipu = tie([edge("shop", "implements", "checkout")], [
    knows("shop", true), knows("shop", false), knows("legacy", false),
  ]);
  assert.deepEqual([cord(khipu, "shop").active, cord(khipu, "legacy").active, cord(khipu, "infra").active], [1, 0, null]);
  assert.equal(cord(khipu, "shop").features, 1);
});

test("the first takeaway has both problems", () => {
  const khipu = tie(
    [edge("shop", "reads", "orders", true), edge("shop", "reads", "loose", true), edge("legacy", "reads", "orders", true)],
    [knows("shop", true), knows("legacy", false), knows("infra", false)],
  );
  assert.deepEqual(khipu.takeaways.map((t) => [t.name, t.tables, t.people]), [["legacy", 1, "gone"], ["shop", 2, null], ["infra", 0, "gone"]]);
});

test("high risk with someone active means that one person holds it", () => {
  const khipu = tie([], [knows("shop", true), knows("legacy", true)], new Map([["shop", "high"], ["legacy", "medium"]]));
  assert.deepEqual(khipu.takeaways, [
    { id: "shop", name: "shop", tables: 0, people: "alone", contact: { id: "ana", name: "ana", via: null } },
  ]);
});

test("creating a table is not using it, so it does not make it shared", () => {
  const khipu = tie([edge("infra", "owns", "orders", null, 0.7), edge("shop", "writes", "orders", false)]);
  assert.deepEqual(cord(khipu, "infra").data.map((k) => [k.name, k.creates, k.confidence]), [["orders", true, 0.7]]);
  assert.equal(cord(khipu, "shop").data[0].creates, false);
  assert.deepEqual(khipu.rows, []);
});

test("a knot keeps the confidence of the link it stands for", () => {
  const khipu = tie([edge("legacy", "owns", "orders", null, 0.95), edge("legacy", "reads", "orders", true, 0.5)]);
  assert.deepEqual(cord(khipu, "legacy").data.map((k) => [k.state, k.confidence]), [["direct", 0.5]]);
});

test("when nobody active knows a system, the contact knows one that shares its data", () => {
  const edges = [edge("legacy", "reads", "orders", true), edge("shop", "writes", "orders", false), edge("infra", "owns", "orders")];
  const people = [knows("legacy", false, "gone"), knows("infra", true, "ops", 90), knows("shop", true, "ana", 5), knows("shop", false, "old", 50)];
  assert.deepEqual(tie(edges, people).takeaways[0].contact, { id: "ana", name: "ana", via: "shop" });
  assert.equal(tie(edges, [knows("legacy", false)]).takeaways[0].contact, null);
});
