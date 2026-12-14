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

test("JPA: the case of a table means nothing, and JPQL names the class", () => {
  const graph = scan("ledger", {
    "Transaction.java": '@Entity\n@Table(name = "TRANSACTIONS")\npublic class Transaction {}',
    "Repo.java": '@Query("SELECT t FROM Transaction t WHERE t.id > ?1")\nList<Transaction> latest(long id);\nDataSourceBuilder.create();',
  });
  assert.deepEqual(links(graph, "reads"), ["table:transactions"]);
  assert.deepEqual(links(graph, "writes"), []);
});

test("SQLAlchemy Core tables and SQL in C# verbatim strings", () => {
  const python = scan("contacts", { "db.py": "t = Table('contacts', MetaData(e), Column('a'))\nconn.execute(t.insert())\nconn.execute(t.select())" });
  assert.deepEqual([links(python, "reads"), links(python, "writes")], [["table:contacts"], ["table:contacts"]]);
  const csharp = scan("worker", { "P.cs": 'c.CommandText = @"CREATE TABLE IF NOT EXISTS votes (\n  id text)";\nc.CommandText = "INSERT INTO votes VALUES (1)";' });
  assert.deepEqual(links(csharp, "owns"), ["table:votes"]);
});

test("a manifest says where things are, not what its repo calls", () => {
  const config = `apiVersion: v1
kind: ConfigMap
data:
  BALANCES_API_ADDR: "cart:8080"
  DATABASE_URL: postgres://admin:hunter22@db:5432/shop
---
env:
  - name: QUOTE_ADDR
    value: "http://payments-svc.prod.svc:80"`;
  const infra = scan("platform", { "config.yaml": config });
  assert.deepEqual([links(infra, "calls"), links(infra, "uses")], [[], []]);
  const { addresses, databases } = infra.nodes.find((n) => n.kind === "repo").props;
  assert.deepEqual(addresses, { BALANCES_API_ADDR: "cart", QUOTE_ADDR: "payments-svc" });
  assert.deepEqual(databases, { DATABASE_URL: { name: "shop", engine: "postgresql" } });
  assert.doesNotMatch(JSON.stringify(infra), /hunter22/);
  // With code next to it, the same file names the target of its own calls.
  const web = scan("web", { "config.yaml": config, "a.py": 'requests.get(os.environ["BALANCES_API_ADDR"])' });
  assert.deepEqual(links(web, "calls"), ["service:cart"]);
});

test("an address with two values is left out", () => {
  const file = (host) => `apiVersion: v1\nkind: ConfigMap\ndata:\n  STOCK_ADDR: "${host}:80"`;
  const graph = scan("platform", { "a.yaml": file("one"), "b.yaml": file("two") });
  assert.deepEqual(graph.nodes.find((n) => n.kind === "repo").props.addresses, {});
});

test("services behind a proxy, a gateway or a registry", () => {
  const graph = scan("gateway", {
    "main.js": "1",
    "default.conf.template": "location / { proxy_pass http://${USER_HOST}:8080/; }\nlocation /q { proxy_pass http://quote:80; }",
    "application.yml": "uri: lb://vets-service",
    "Api.java": '@FeignClient(name = "orders-service")\ninterface Orders {}',
  });
  assert.deepEqual(links(graph, "calls"), ["service:orders", "service:quote", "service:user", "service:vets"]);
});

test("systems behind their own library, and addresses that are not services", () => {
  const graph = scan("shop", {
    "a.js": `const { FlagdProvider } = require("@openfeature/flagd-provider");
OpenFeature.setProvider(new FlagdProvider());
const back = process.env.ALLOWED_OAUTH_REDIRECT_URI;
await fetch(back);`,
  });
  assert.deepEqual([links(graph, "uses"), links(graph, "calls")], [["external:flagd"], []]);
  assert.equal(graph.evidence.find((e) => e.dst_key === "external:flagd").line_start, 2);
});

test("queues of AMQP clients", () => {
  const go = scan("dispatch", { "main.go": 'msgs, err := ch.Consume("orders", "", true, false, false, false, nil)' });
  assert.deepEqual([links(go, "consumes"), links(go, "publishes")], [["topic:orders"], []]);
  const python = scan("pay", { "mq.py": "ROUTING_KEY = 'orders'\nself._channel.basic_publish(exchange=E, routing_key=ROUTING_KEY)" });
  assert.deepEqual(links(python, "publishes"), ["topic:orders"]);
});

test("CREATE DATABASE IF NOT EXISTS", () => {
  const graph = scan("vets", { "A.java": "class A {}", "schema.sql": "CREATE DATABASE IF NOT EXISTS clinic;\nCREATE TABLE IF NOT EXISTS vets (id int);" });
  assert.deepEqual(links(graph, "uses"), ["database:clinic"]);
});

test("a commit without an author name does not break the scan", () => {
  const graph = scan("cart", { "a.js": "1" }, { commits: [{ ...commit, name: "" }] });
  assert.equal(graph.nodes.find((n) => n.kind === "person").name, "Unknown author");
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

test("what a hosting platform, an email or a logo sets is not a service, and known platforms are outside", () => {
  const graph = scanRepo({
    fullName: "acme/acme-web", commitSha: "abc", commits: [], knownRepos: [],
    files: [{ path: "src/links.ts", text: `const own = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const from = process.env.RESEND_FROM_ADDRESS;
const logo = process.env.LOGO_URL;
const auth = process.env.SUPABASE_URL;
const files = process.env.R2_ENDPOINT;` }],
  });
  assert.deepEqual([links(graph, "calls"), links(graph, "uses").sort()], [[], ["external:r2", "external:supabase"]]);
});

test("a variable without the name of the company finds its repo", () => {
  const scan = (knownRepos) => links(scanRepo({
    fullName: "acme/acme-web", commitSha: "abc", commits: [], knownRepos,
    files: [{ path: "a.ts", text: "const doctors = process.env.DOCTORS_APP_URL;" }],
  }), "calls");
  assert.deepEqual(scan(["acme/acme-web", "acme/acme-doctors", "acme/acme-admin"]), ["service:acme-doctors"]);
  // Two repos that share a word are not a company name.
  assert.deepEqual(scan(["acme/acme-web", "acme/acme-doctors", "acme/cart", "acme/orders"]), ["service:doctors"]);
});
