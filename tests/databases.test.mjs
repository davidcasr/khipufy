// Which database a service uses when its code only names the engine: node --test tests/databases.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { joinDatabases } from "../src/lib/databases.ts";

const db = (id, named, engine) => ({ id, kind: "database", props: { named, engine } });
const edge = (src_id, kind, dst_id) => ({ id: `${src_id} ${kind} ${dst_id}`, src_id, dst_id, kind, confidence: 0.7 });
const nodes = [
  { id: "shop", kind: "service" }, { id: "old", kind: "service" }, { id: "orders", kind: "table" }, { id: "stray", kind: "table" },
  db("pg", false, "postgresql"), db("store", true, "postgresql"), db("other", true, "postgresql"),
];
const base = [edge("store", "contains", "orders"), edge("shop", "uses", "pg"), edge("shop", "writes", "orders")];
const uses = ({ edges }) => edges.filter((e) => e.kind === "uses").map((e) => `${e.src_id}>${e.dst_id}`);
const has = ({ nodes: list }, id) => list.some((n) => n.id === id);

test("the engine becomes the database that holds its tables", () => {
  const graph = joinDatabases(nodes, base);
  assert.deepEqual(uses(graph), ["shop>store"]);
  assert.equal(has(graph, "pg"), false);
});

test("the engine stays for whoever touches no table", () => {
  const graph = joinDatabases(nodes, [...base, edge("old", "uses", "pg")]);
  assert.deepEqual(uses(graph), ["shop>store", "old>pg"]);
  assert.equal(has(graph, "pg"), true);
});

test("nothing is guessed with a table of unknown place, two databases or another engine", () => {
  assert.deepEqual(uses(joinDatabases(nodes, [...base, edge("shop", "reads", "stray")])), ["shop>pg"]);
  assert.deepEqual(uses(joinDatabases(nodes, [...base, edge("other", "contains", "stray"), edge("shop", "reads", "stray")])), ["shop>pg"]);
  const mysql = nodes.map((n) => (n.id === "pg" ? db("pg", false, "mysql") : n));
  assert.deepEqual(uses(joinDatabases(mysql, base)), ["shop>pg"]);
});

test("a system that already names the database keeps one link", () => {
  assert.deepEqual(uses(joinDatabases(nodes, [...base, edge("shop", "uses", "store")])), ["shop>store"]);
});
