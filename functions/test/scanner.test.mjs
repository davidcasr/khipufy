import assert from "node:assert/strict";
import { test } from "node:test";
import { classify, fitPayload, scanRepo } from "../src/scanner/index.mjs";

const commit = { name: "Ana", email: "ana@example.com", login: null, date: "2026-01-02T10:00:00Z", additions: 3, deletions: 1 };
const scan = (name, files, options = {}) =>
  scanRepo({
    fullName: `acme/${name}`,
    commitSha: "abc",
    files: Object.entries(files).map(([path, text]) => ({ path, text })),
    commits: [commit],
    knownRepos: ["acme/product-catalog", "acme/payments-svc", "acme/cart"],
    ...options,
  });
const links = (graph, kind) => graph.edges.filter((e) => e.kind === kind).map((e) => e.dst_key).sort();

test("SQL inside strings: reads, writes and nothing from comments", () => {
  const graph = scan("billing", {
    "src/report.php": `<?php
// SELECT * FROM old.comments
$q = 'SELECT o.id FROM accounting."order" o '
   . 'JOIN accounting.orderitem i ON i.order_id = o.id';
$u = "UPDATE accounting.\\"order\\" SET status = 'x' WHERE id = 1";
$d = "DELETE FROM carts WHERE id = 1";`,
  });
  assert.deepEqual(links(graph, "reads"), ["table:accounting.order", "table:accounting.orderitem"]);
  assert.deepEqual(links(graph, "writes"), ["table:accounting.order", "table:carts"]);
  const item = graph.evidence.find((e) => e.dst_key === "table:accounting.orderitem");
  assert.deepEqual([item.path, item.line_start, item.detail.op], ["src/report.php", 4, "SELECT"]);
});

test("SQL: plain English, CTEs and functions are not tables", () => {
  const graph = scan("jobs", {
    "a.py": `log("select a file from the list")
q = """WITH recent AS (SELECT id FROM sales.orders) SELECT * FROM recent"""
r = "SELECT EXTRACT(day FROM created_at) FROM generate_series(1, 2)"`,
  });
  assert.deepEqual(links(graph, "reads"), ["table:sales.orders"]);
});

test("a migration on someone else's table is a write", () => {
  const graph = scan("legacy", { "x.php": "<?php echo 1;", "sql/003.sql": 'ALTER TABLE accounting."order" ADD COLUMN s text;' });
  const edge = graph.edges.find((e) => e.kind === "writes");
  assert.equal(edge.dst_key, "table:accounting.order");
  assert.equal(edge.props.schema_change, true);
});

test("CREATE TABLE owns the table, and its seed rows are not writes", () => {
  const graph = scan("infra", { "init.sql": "CREATE TABLE sales.orders (id int);\nINSERT INTO sales.orders VALUES (1, 'taken from the shelf');" });
  assert.deepEqual(links(graph, "owns"), ["table:sales.orders"]);
  assert.deepEqual(links(graph, "writes"), []);
  assert.deepEqual(links(graph, "reads"), []);
  // No code: it is a repo, not a service.
  assert.equal(graph.nodes.some((n) => n.kind === "service"), false);
  assert.equal(graph.contributions[0].node_kind, "repo");
});

test("Entity Framework mapping", () => {
  const graph = scan("accounting", {
    "Entities.cs": '[Table("order", Schema = "accounting")]\npublic class OrderEntity {}',
    "Consumer.cs": "db.Add(order); db.SaveChanges();",
  });
  assert.deepEqual(links(graph, "writes"), ["table:accounting.order"]);
  assert.deepEqual(links(graph, "owns"), ["table:accounting.order"]);
});

test("calls to services use the name of the repo in the workspace", () => {
  const graph = scan("checkout", {
    "main.go": `c := pb.NewProductCatalogServiceClient(conn)
mustMapEnv(&svc.payments, os.Getenv("PAYMENTS_ADDR"))
mustMapEnv(&svc.quote, os.Getenv("QUOTE_SERVICE_ADDR"))
otel := os.Getenv("OTEL_COLLECTOR_HOST")
resp, err := http.Post("https://api.stripe.com/v1/charges", "", nil)`,
  });
  assert.deepEqual(links(graph, "calls"), ["service:payments-svc", "service:product-catalog", "service:quote"]);
  assert.deepEqual(links(graph, "uses"), ["external:api.stripe.com"]);
});

test("deploy files say nothing about this repo's calls", () => {
  const graph = scan("checkout", { "main.go": "package main", "docker-compose.yml": "environment:\n  - CART_ADDR=cart:8080" });
  assert.deepEqual(links(graph, "calls"), []);
});

test("queues: who publishes and who consumes", () => {
  const producer = scan("shop", { "p.go": 'func topic() string {\n v := os.Getenv("KAFKA_TOPIC")\n if v != "" { return v }\n return "orders"\n}\nsarama.NewAsyncProducer(b, c)' });
  assert.deepEqual(links(producer, "publishes"), ["topic:orders"]);
  const consumer = scan("fraud", { "m.kt": 'val topic: String = System.getenv("KAFKA_TOPIC") ?: "orders"\nval c = KafkaConsumer<String, ByteArray>(props)' });
  assert.deepEqual(links(consumer, "consumes"), ["topic:orders"]);
  assert.deepEqual(links(consumer, "publishes"), []);
});

test("a password in the code is reported without its value", () => {
  const graph = scan("legacy", { "db.php": '<?php pg_connect("host=db dbname=shop user=app password=Sup3rS3cret!");' });
  assert.deepEqual(links(graph, "uses"), ["database:shop"]);
  assert.equal(graph.evidence[0].detail.hardcoded_password, true);
  assert.doesNotMatch(JSON.stringify(graph), /Sup3rS3cret/);
});

test("people: one per login, no email stored, bots marked", () => {
  const graph = scan("cart", { "a.js": "1" }, {
    commits: [
      { ...commit, login: "Ana" },
      { ...commit, email: "123+ana@users.noreply.github.com" },
      commit,
      { ...commit, name: "dependabot[bot]", email: "49+dependabot[bot]@users.noreply.github.com" },
    ],
    reviews: [{ login: "ana", date: "2026-03-01T00:00:00Z" }],
  });
  const ana = graph.contributions.find((c) => c.person_key === "person:github:ana");
  assert.deepEqual([ana.commits, ana.reviews, ana.last_at], [2, 1, "2026-03-01T00:00:00.000Z"]);
  assert.equal(graph.contributions.length, 3);
  assert.equal(graph.nodes.find((n) => n.name === "dependabot[bot]").props.is_bot, true);
  assert.doesNotMatch(JSON.stringify(graph), /ana@example\.com/);
});

test("files that are not worth reading", () => {
  for (const path of ["node_modules/a/i.js", "src/a.test.ts", "go/x_test.go", "a/pb/x.pb.go", "logo.png", "package-lock.json"]) {
    assert.equal(classify(path), null, path);
  }
  assert.equal(classify("src/main.go"), "code");
});

test("a huge graph is cut down to what the API accepts", () => {
  const edge = { src_key: "service:a", dst_key: "table:t", kind: "reads" };
  const graph = {
    nodes: Array.from({ length: 900 }, (_, i) => ({ kind: "person", key: `p${i}`, name: "x".repeat(40) })),
    edges: [],
    evidence: Array.from({ length: 900 }, () => ({ ...edge, path: "y".repeat(200) })),
    contributions: Array.from({ length: 900 }, (_, i) => ({ person_key: `p${i}`, last_at: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}` })),
  };
  const small = fitPayload(graph, 60_000);
  assert.ok(JSON.stringify(small).length <= 60_000);
  assert.ok(small.contributions.length > 0);
  assert.equal(fitPayload(graph, 1e9), graph);
});
