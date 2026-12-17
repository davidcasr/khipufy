// The graph on plain Postgres with pgvector, without AWS: migrations, scan to graph, impact,
// shared database, experts, knowledge risk, model summaries and row level security.
// DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run test:graph
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { scanRepo } from "../functions/src/scanner/index.mjs";
import { DEMO_ORG, demoOrg } from "./fixtures/demo-org.mjs";
import { createDatabase, hasDatabase } from "./support/db.mjs";

const SERVICE = "service_role";

describe("graph", { skip: !hasDatabase && "set DATABASE_URL to a Postgres 16 server with pgvector" }, () => {
  let db;
  let demo;
  const scans = new Map();
  const id = async (kind, key) => (await db.query("select id from nodes where workspace_id = $1 and kind = $2 and key = $3", [demo, kind, key]))[0]?.id;

  async function openScan(workspace, fullName) {
    const [repo] = await db.query(
      `insert into repos (workspace_id, full_name) values ($1, $2)
       on conflict (workspace_id, full_name) do update set status = repos.status returning id`,
      [workspace, fullName],
    );
    const [scan] = await db.query("insert into scans (workspace_id, repo_id, status) values ($1, $2, 'running') returning id", [workspace, repo.id]);
    return { repoId: repo.id, scanId: scan.id };
  }

  async function scanAll(workspace, org = demoOrg()) {
    const known = org.map((repo) => `${DEMO_ORG}/${repo.name}`);
    for (const repo of org) {
      const fullName = `${DEMO_ORG}/${repo.name}`;
      const graph = scanRepo({
        fullName,
        commitSha: "c0ffee",
        files: Object.entries(repo.files).map(([path, text]) => ({ path, text })),
        commits: repo.commits,
        reviews: repo.reviews ?? [],
        knownRepos: known,
      });
      const { scanId } = await openScan(workspace, fullName);
      await db.as(SERVICE, null, (q) => q("select apply_scan($1, $2)", [scanId, graph]), { keep: true });
      if (workspace === demo) scans.set(repo.name, scanId);
    }
  }

  before(async () => {
    db = await createDatabase();
    [{ id: demo }] = await db.query("select id from workspaces where slug = 'demo'");
    await scanAll(demo);
  });

  after(() => db?.drop());

  describe("scan to graph", () => {
    test("services, tables, queues, externals and people", async () => {
      const counts = Object.fromEntries(
        (await db.query("select kind, count(*)::int as n from nodes where workspace_id = $1 group by kind", [demo])).map((r) => [r.kind, r.n]),
      );
      // quote is called but not in the workspace yet: a service without a repo.
      assert.equal(counts.service, 9);
      assert.equal(counts.table, 4);
      assert.equal(counts.topic, 1);
      assert.equal(counts.external, 1);
      assert.equal(counts.person, 9);
      const [quote] = await db.query("select repo_id from nodes where key = 'service:quote'");
      assert.equal(quote.repo_id, null);
    });

    test("every edge keeps its evidence: file and line, never code", async () => {
      const rows = await db.query(
        `select v.path, v.line_start, v.detail from evidence v join edges e on e.id = v.edge_id
         join nodes s on s.id = e.src_id join nodes t on t.id = e.dst_id
         where s.key = 'service:legacy-backoffice' and t.key = 'table:catalog.products' and e.kind = 'writes'`,
      );
      assert.deepEqual(rows, [{ path: "admin/products.php", line_start: 2, detail: { op: "UPDATE" } }]);
      const all = JSON.stringify(await db.query("select * from evidence"));
      assert.doesNotMatch(all, /pg_query|SELECT id/);
    });

    test("calls, publishes and consumes", async () => {
      const edges = await db.query(
        `select s.name as src, e.kind, t.name as dst from edges e join nodes s on s.id = e.src_id join nodes t on t.id = e.dst_id
         where e.workspace_id = $1 and e.kind in ('calls', 'publishes', 'consumes') order by 1, 2, 3`,
        [demo],
      );
      assert.deepEqual(
        edges.map((e) => `${e.src} ${e.kind} ${e.dst}`),
        [
          "accounting consumes orders",
          "checkout calls cart",
          "checkout calls payment",
          "checkout calls product-catalog",
          "checkout calls shipping",
          "checkout publishes orders",
          "fraud-detection consumes orders",
          "shipping calls quote",
        ],
      );
    });

    test("a placeholder service takes its repo when that repo is scanned", async () => {
      const [{ id: workspace }] = await db.query("insert into workspaces (name, slug) values ('Late', 'late-repo') returning id");
      const org = demoOrg();
      const checkout = org.find((r) => r.name === "checkout");
      const cart = org.find((r) => r.name === "cart");
      await scanAll(workspace, [checkout]);
      await scanAll(workspace, [checkout, cart]);
      const rows = await db.query("select count(*)::int as n, bool_and(repo_id is not null) as owned from nodes where workspace_id = $1 and key = 'service:cart'", [workspace]);
      assert.deepEqual(rows, [{ n: 1, owned: true }]);
    });

    test("a rescan drops what the repo no longer has", async () => {
      const [{ id: workspace }] = await db.query("insert into workspaces (name, slug) values ('Rescan', 'rescan') returning id");
      const legacy = demoOrg().find((r) => r.name === "legacy-backoffice");
      await scanAll(workspace, [legacy]);
      const files = Object.fromEntries(Object.entries(legacy.files).filter(([path]) => path !== "admin/products.php"));
      await scanAll(workspace, [{ ...legacy, files }]);
      const tables = await db.query(
        "select t.key from edges e join nodes t on t.id = e.dst_id where e.workspace_id = $1 and t.kind = 'table' order by 1",
        [workspace],
      );
      assert.ok(!tables.some((t) => t.key === "table:catalog.products"));
      const orphans = await db.query("select key from nodes where workspace_id = $1 and key = 'table:catalog.products'", [workspace]);
      assert.deepEqual(orphans, []);
    });
  });

  describe("links that need more than one repo", () => {
    const config = (body) => ({ "config.yaml": `apiVersion: v1\nkind: ConfigMap\ndata:\n${body}` });
    const repo = (name, files) => ({ name, files, commits: [] });
    async function company(slug, repos) {
      const [{ id: workspace }] = await db.query("insert into workspaces (name, slug, max_repos) values ($1, $1, 20) returning id", [slug]);
      await scanAll(workspace, repos);
      return workspace;
    }
    const edges = async (workspace, ...kinds) =>
      (
        await db.query(
          `select s.name || ' ' || e.kind || ' ' || d.name as edge from edges e join nodes s on s.id = e.src_id join nodes d on d.id = e.dst_id
           where e.workspace_id = $1 and e.kind = any($2) order by 1`,
          [workspace, kinds],
        )
      ).map((row) => row.edge);
    const names = async (workspace, kind) =>
      (await db.query("select name from nodes where workspace_id = $1 and kind = $2 order by 1", [workspace, kind])).map((row) => row.name);

    const web = repo("web", { "a.py": 'requests.get(os.environ["BALANCES_API_ADDR"])' });
    const reader = repo("balancereader", { "a.py": 'q = "SELECT amount FROM transactions"\nimport psycopg2\nuri = os.environ["LEDGER_DB_URI"]' });
    const platform = repo("platform", config('  BALANCES_API_ADDR: "balancereader:8080"\n  LEDGER_DB_URI: postgresql://u:p@db:5432/ledger'));

    test("a variable of the deployment names the service and the database, in any order of scan", async () => {
      for (const [slug, order] of [["config-last", [web, reader, platform]], ["config-first", [platform, reader, web]]]) {
        const workspace = await company(slug, order);
        assert.deepEqual(await edges(workspace, "calls", "uses"), ["balancereader uses ledger", "web calls balancereader"], slug);
        // No placeholder is left behind, and the proof moved with the link.
        assert.deepEqual([await names(workspace, "service"), await names(workspace, "database")], [["balancereader", "web"], ["ledger"]]);
        const [proof] = await db.query("select v.path from evidence v join edges e on e.id = v.edge_id where e.workspace_id = $1 and e.kind = 'calls'", [workspace]);
        assert.equal(proof.path, "a.py");
        const [{ id: ledger }] = await db.query("select id from nodes where workspace_id = $1 and key = 'database:ledger'", [workspace]);
        assert.deepEqual((await db.query("select name from impact($1) where depth = 1", [ledger])).map((row) => row.name), ["balancereader"]);
        // Scanning again ends in the same graph.
        await scanAll(workspace, order);
        assert.deepEqual(await edges(workspace, "calls", "uses"), ["balancereader uses ledger", "web calls balancereader"], slug);
      }
    });

    test("a table created by a repo without code has no owner to skip when several services use it", async () => {
      const schema = repo("ledger-db", { "init.sql": "CREATE TABLE transactions (id int);" });
      const writer = repo("ledgerwriter", { "a.py": 'q = "INSERT INTO transactions (id) VALUES (1)"' });
      const workspace = await company("schema-repo", [schema, reader, writer]);
      const access = await db.query("select distinct is_direct from table_access where workspace_id = $1", [workspace]);
      assert.deepEqual(access, [{ is_direct: null }]);
      const shared = await db.query("select name, state, direct_services from shared_tables where workspace_id = $1", [workspace]);
      assert.deepEqual(shared, [{ name: "transactions", state: "no_owner", direct_services: 0 }]);
    });

    test("two deployments that disagree decide nothing", async () => {
      const other = repo("platform-eu", config('  BALANCES_API_ADDR: "balances-eu:8080"\n  LEDGER_DB_URI: postgresql://u:p@db:5432/ledger_eu'));
      const workspace = await company("disagree", [web, reader, platform, other]);
      assert.deepEqual(await edges(workspace, "calls", "uses"), ["balancereader uses postgresql", "web calls balances"]);
    });

    test("the engine becomes the named database that holds its tables", async () => {
      const infra = (sql) => repo("infra", { "init.sql": sql });
      const sql = "CREATE DATABASE store;\nCREATE TABLE transactions (id int);";
      const joined = await company("by-table", [reader, infra(sql)]);
      assert.deepEqual(await edges(joined, "uses"), ["balancereader uses store"]);
      // A table of unknown place: nothing is guessed.
      const stray = repo("balancereader", { "a.py": 'import psycopg2\nq = "SELECT 1 FROM transactions JOIN elsewhere ON true"' });
      assert.deepEqual(await edges(await company("stray", [stray, infra(sql)]), "uses"), ["balancereader uses postgresql"]);
    });

    test("a table belongs to its only user, until a second one appears", async () => {
      const infra = repo("infra", { "init.sql": "CREATE TABLE transactions (id int);" });
      const workspace = await company("only-user", [infra, reader]);
      assert.deepEqual(await edges(workspace, "owns"), ["balancereader owns transactions", "infra owns transactions"]);
      const direct = async () => (await db.query("select bool_or(is_direct) as direct from table_access where workspace_id = $1", [workspace]))[0].direct;
      assert.equal(await direct(), false);
      await scanAll(workspace, [repo("history", { "a.py": 'q = "SELECT id FROM transactions"' })]);
      assert.deepEqual(await edges(workspace, "owns"), ["infra owns transactions"]);
      assert.equal(await direct(), null);
    });

    test("clients cannot call it", async () => {
      for (const role of ["anon", "authenticated"]) {
        await assert.rejects(db.as(role, null, (q) => q("select resolve_links($1)", [demo])), /permission denied/);
        await assert.rejects(db.as(role, null, (q) => q("select move_edge($1, $1)", [demo])), /permission denied/);
      }
    });
  });

  describe("case 5: shared database", () => {
    test("tables touched by several repos, with direct access", async () => {
      const rows = await db.as("anon", null, (q) =>
        q("select name, repos, writer_repos, direct_services, direct_writer_repos, state from shared_tables order by name"),
      );
      assert.deepEqual(rows, [
        { name: "accounting.order", repos: 2, writer_repos: 2, direct_services: 1, direct_writer_repos: 1, state: "direct" },
        { name: "accounting.orderitem", repos: 2, writer_repos: 1, direct_services: 1, direct_writer_repos: 0, state: "direct" },
        { name: "accounting.shipping", repos: 2, writer_repos: 1, direct_services: 1, direct_writer_repos: 0, state: "direct" },
        { name: "catalog.products", repos: 2, writer_repos: 1, direct_services: 1, direct_writer_repos: 1, state: "direct" },
      ]);
    });

    test("the owner is the service, not the infrastructure repo that creates the table", async () => {
      const rows = await db.query(
        `select t.name, r.full_name from shared_tables t join repos r on r.id = t.owner_repo where t.workspace_id = $1 order by 1`,
        [demo],
      );
      assert.deepEqual(
        rows.map((r) => `${r.name} ${r.full_name}`),
        [
          "accounting.order khipufy-demo/accounting",
          "accounting.orderitem khipufy-demo/accounting",
          "accounting.shipping khipufy-demo/accounting",
          "catalog.products khipufy-demo/product-catalog",
        ],
      );
    });

    test("a table with no owner is shared, not direct", async () => {
      const [{ id: workspace }] = await db.query("insert into workspaces (name, slug) values ('Orphan', 'orphan') returning id");
      const reader = (name) => ({ name, files: { "a.py": 'q = "SELECT id FROM billing.invoices"' }, commits: [] });
      await scanAll(workspace, [reader("reports"), reader("exports")]);
      const rows = await db.query("select name, state from shared_tables where workspace_id = $1", [workspace]);
      assert.deepEqual(rows, [{ name: "billing.invoices", state: "no_owner" }]);
    });
  });

  describe("case 1: impact", () => {
    test("changing accounting.order reaches the services and the monolith", async () => {
      const start = await id("table", "table:accounting.order");
      const rows = await db.as("anon", null, (q) => q("select name, kind, depth, via from impact($1) order by depth, name", [start]));
      // Whoever reads or writes the table depends on it. The database and the owner hold it, they don't depend on it.
      const first = rows.filter((r) => r.depth === 1).map((r) => `${r.name} ${r.via[0]}`);
      assert.deepEqual(first, ["accounting writes", "legacy-backoffice writes"]);
      assert.deepEqual([...new Set(rows.map((r) => r.kind))].sort(), ["service", "table"]);
    });

    test("a change in checkout reaches the consumers of its topic, and stops under the confidence floor", async () => {
      const checkout = await id("service", "service:checkout");
      const rows = await db.query("select name, depth from impact($1) order by depth, name", [checkout]);
      // Through the topic to its consumers, through accounting to the tables it owns, and from
      // there to the monolith that writes them without its API.
      assert.deepEqual(rows.map((r) => `${r.depth} ${r.name}`), [
        "1 orders",
        "2 accounting",
        "2 fraud-detection",
        "3 accounting.order",
        "3 accounting.orderitem",
        "3 accounting.shipping",
        "4 legacy-backoffice",
      ]);
      // orders is 0.9 sure; its consumers, 0.9 × 0.9 = 0.81: under 0.85 the walk stops at the topic.
      const strict = await db.query("select name from impact($1, 6, 0.85)", [checkout]);
      assert.deepEqual(strict, [{ name: "orders" }]);
      assert.equal((await db.query("select name from impact($1, 1)", [checkout])).length, 1);
    });
  });

  describe("case 3: experts and knowledge risk", () => {
    test("experts of a service: decayed score, active flag, no bots", async () => {
      const node = await id("service", "service:accounting");
      const rows = await db.as("anon", null, (q) => q("select name, commits, reviews, active from experts($1)", [node]));
      assert.deepEqual(rows, [
        { name: "Lucia Q", commits: 40, reviews: 0, active: true },
        { name: "Omar R", commits: 15, reviews: 1, active: true },
      ]);
    });

    test("experts of a repo come from its service", async () => {
      const repo = await id("repo", "repo:khipufy-demo/product-catalog");
      const rows = await db.query("select name, via from experts($1)", [repo]);
      assert.deepEqual(rows, [{ name: "Wen T", via: ["product-catalog"] }]);
    });

    test("knowledge risk: bus factor 1 and the main author gone", async () => {
      const rows = await db.as("anon", null, (q) =>
        q(
          `select k.name, k.bus_factor, k.main_active, k.risk, p.name as main
           from knowledge_risk k join nodes p on p.id = k.main_person_id
           where k.kind = 'service' order by k.name`,
        ),
      );
      const by = Object.fromEntries(rows.map((r) => [r.name, r]));
      assert.deepEqual(by["legacy-backoffice"], { name: "legacy-backoffice", bus_factor: 1, main_active: false, risk: "high", main: "Tomas G" });
      assert.equal(by["fraud-detection"].risk, "medium");
      assert.equal(by["fraud-detection"].bus_factor, 1);
      assert.equal(by.checkout.risk, "low");
      assert.equal(by.checkout.bus_factor, 2);
      assert.equal(by.accounting.main, "Lucia Q");
    });

    test("knowledge risk: the main person is who knows it best now, with their own last commit", async () => {
      const rows = await db.query(
        `select k.name, k.main_active, k.active_people, k.main_last_at, k.last_activity, x.last_at as own_last_at
         from knowledge_risk k
         join expertise x on x.node_id = k.node_id and x.person_id = k.main_person_id
         where k.kind = 'service'`,
      );
      assert.ok(rows.length > 0);
      for (const r of rows) {
        assert.deepEqual(r.main_last_at, r.own_last_at, r.name);
        assert.ok(r.main_last_at <= r.last_activity, r.name);
        assert.equal(r.main_active, r.main_last_at > new Date(Date.now() - 180 * 86400e3), r.name);
      }
      const experts = await db.query("select name from experts($1, 1)", [await id("service", "service:accounting")]);
      const [risk] = await db.query("select p.name from knowledge_risk k join nodes p on p.id = k.main_person_id where k.name = 'accounting'");
      assert.equal(risk.name, experts[0].name);
    });
  });

  describe("chat limits", () => {
    const start = (q, workspace, { asker = "visitor", limit = 20, reserve = 0.1, cap = 30 } = {}) =>
      q("select start_question($1, $2, $3, $4, $5, 'm') as id", [workspace, asker, limit, cap, reserve]).then(([row]) => row.id);
    const asService = (fn) => db.as(SERVICE, null, fn, { keep: true });
    const spent = async (workspace) =>
      Number((await db.query("select coalesce(sum(cost_usd), 0) as usd from model_usage where workspace_id = $1", [workspace]))[0].usd);
    const newWorkspace = async (slug) => (await db.query("insert into workspaces (name, slug) values ('Chat', $1) returning id", [slug]))[0].id;

    test("a question counts its reserve until the real cost is known", async () => {
      const workspace = await newWorkspace("chat-cost");
      const usage = await asService((q) => start(q, workspace));
      assert.equal(await spent(workspace), 0.1);
      await asService((q) => q("select finish_question($1, 5000, 300, 0.02)", [usage]));
      assert.equal(await spent(workspace), 0.02);
    });

    test("each visitor has a daily limit", async () => {
      const workspace = await newWorkspace("chat-limit");
      for (let i = 0; i < 2; i++) await asService((q) => start(q, workspace, { limit: 2 }));
      await assert.rejects(asService((q) => start(q, workspace, { limit: 2 })), /question_limit_reached/);
      await asService((q) => start(q, workspace, { limit: 2, asker: "someone-else" }));
    });

    test("questions asked at once cannot go over the budget", async () => {
      const workspace = await newWorkspace("chat-budget");
      const results = await Promise.allSettled(Array.from({ length: 4 }, () => asService((q) => start(q, workspace, { reserve: 2 }))));
      // 5 USD a month: two reserves of 2 USD fit.
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
      assert.match(results.find((r) => r.status === "rejected").reason.message, /budget_reached/);
      const other = await newWorkspace("chat-app-cap");
      await assert.rejects(asService((q) => start(q, other, { cap: 0.01 })), /budget_reached/);
    });

    test("clients cannot book, close or read questions, and the address is never stored", async () => {
      for (const role of ["anon", "authenticated"]) {
        await assert.rejects(db.as(role, "u", (q) => start(q, demo)), /permission denied/);
        await assert.rejects(db.as(role, "u", (q) => q("select finish_question(1, 0, 0, 0)")), /permission denied/);
        await assert.rejects(db.as(role, "u", (q) => q("select * from chat_questions")), /permission denied/);
        await assert.rejects(db.as(role, "u", (q) => q("select * from private.chat_secret")), /permission denied/);
      }
      const rows = await db.query("select asker from chat_questions");
      assert.ok(rows.length > 0 && rows.every((r) => /^[0-9a-f]{64}$/.test(r.asker)));
    });
  });

  describe("model summaries", () => {
    const result = (features) => ({
      node: { kind: "service", key: "service:checkout" },
      summary: { en: "Takes the cart and places the order.", es: "Toma el carrito y crea la orden." },
      features,
      usage: { model_id: "us.amazon.nova-lite-v1:0", input_tokens: 1200, output_tokens: 300, cost_usd: 0.0001 },
    });
    const placeOrder = {
      key: "feature:place-order",
      name: "Place order",
      domain_key: "domain:orders",
      domain: "Orders",
      summary: { en: "Buy what is in the cart.", es: "Comprar lo que hay en el carrito." },
      confidence: 0.7,
    };

    test("summaries, features and domains, written only by the service role", async () => {
      const scanId = scans.get("checkout");
      await assert.rejects(db.as("authenticated", null, (q) => q("select apply_summaries($1, $2)", [scanId, result([placeOrder])])), /permission denied/);
      await db.as(SERVICE, null, (q) => q("select apply_summaries($1, $2)", [scanId, result([placeOrder])]), { keep: true });
      const [service] = await db.query("select summary from nodes where workspace_id = $1 and key = 'service:checkout'", [demo]);
      assert.equal(service.summary.es, "Toma el carrito y crea la orden.");
      const edges = await db.query(
        `select s.name as src, e.kind, t.name as dst, e.method from edges e join nodes s on s.id = e.src_id
         join nodes t on t.id = e.dst_id where e.workspace_id = $1 and e.kind in ('implements', 'part_of') order by e.kind`,
        [demo],
      );
      assert.deepEqual(edges, [
        { src: "checkout", kind: "implements", dst: "Place order", method: "llm" },
        { src: "Place order", kind: "part_of", dst: "Orders", method: "llm" },
      ]);
      const [usage] = await db.query("select model_id, cost_usd from model_usage where scan_id = $1", [scanId]);
      assert.equal(usage.model_id, "us.amazon.nova-lite-v1:0");
    });

    test("experts and risk of a feature come from the services that implement it", async () => {
      const feature = await id("feature", "feature:place-order");
      const experts = await db.query("select name from experts($1)", [feature]);
      assert.deepEqual(experts.map((r) => r.name), ["Omar R", "Wen T", "Lucia Q"]);
      const domain = await id("domain", "domain:orders");
      assert.equal((await db.query("select name from experts($1)", [domain])).length, 3);
      const [risk] = await db.query("select layer, bus_factor, risk from knowledge_risk where node_id = $1", [feature]);
      assert.deepEqual(risk, { layer: "product", bus_factor: 2, risk: "low" });
    });

    test("a feature link keeps the facts that backed it, and older results leave none", async () => {
      const scanId = scans.get("checkout");
      const basis = [{ kind: "changes", name: "accounting.order" }, { kind: "readme" }];
      const props = async () =>
        (await db.query("select props from edges where workspace_id = $1 and kind = 'implements'", [demo]))[0].props;
      await db.as(SERVICE, null, (q) => q("select apply_summaries($1, $2)", [scanId, result([{ ...placeOrder, basis }])]), { keep: true });
      assert.deepEqual((await props()).basis, basis);
      await db.as(SERVICE, null, (q) => q("select apply_summaries($1, $2)", [scanId, result([placeOrder])]), { keep: true });
      assert.equal("basis" in (await props()), false);
    });

    test("a rule rescan keeps the model's features", async () => {
      const checkout = demoOrg().find((r) => r.name === "checkout");
      await scanAll(demo, [checkout]);
      const rows = await db.query("select count(*)::int as n from edges where kind = 'implements' and workspace_id = $1", [demo]);
      assert.equal(rows[0].n, 1);
    });

    test("a new summary without the feature removes it and its empty domain", async () => {
      await db.as(SERVICE, null, (q) => q("select apply_summaries($1, $2)", [scans.get("checkout"), result([])]), { keep: true });
      const left = await db.query("select kind from nodes where workspace_id = $1 and kind in ('feature', 'domain')", [demo]);
      assert.deepEqual(left, []);
    });

    test("the budget left counts this workspace and the whole app", async () => {
      const [{ left }] = await db.as(SERVICE, null, (q) => q("select model_budget_left($1, 30)::float as left", [demo]));
      assert.ok(left > 4.99 && left < 5);
      const [{ global }] = await db.as(SERVICE, null, (q) => q("select model_budget_left($1, 0.0001)::float as global", [demo]));
      assert.ok(global <= 0);
    });
  });

  describe("row level security on the new queries", () => {
    test("a member of another company sees none of its graph through the views", async () => {
      await db.query("insert into auth.\"user\" (id, name) values ('u-ana', 'Ana')");
      const [{ id: workspace }] = await db.query("insert into workspaces (name, slug) values ('Acme', 'acme-rls') returning id");
      await db.query("insert into workspace_members (workspace_id, user_id, role) values ($1, 'u-ana', 'owner')", [workspace]);
      const reader = (name) => ({ name, files: { "a.py": 'q = "SELECT id FROM secret.payroll"' }, commits: [] });
      await scanAll(workspace, [reader("hr"), reader("finance")]);

      const visitor = await db.as("anon", null, (q) => q("select name from shared_tables where name = 'secret.payroll'"));
      assert.deepEqual(visitor, []);
      const member = await db.as("authenticated", "u-ana", (q) => q("select name from shared_tables where name = 'secret.payroll'"));
      assert.deepEqual(member, [{ name: "secret.payroll" }]);
      const node = (await db.query("select id from nodes where workspace_id = $1 and kind = 'service' limit 1", [workspace]))[0].id;
      assert.deepEqual(await db.as("anon", null, (q) => q("select * from impact($1)", [node])), []);
      assert.deepEqual(await db.as("anon", null, (q) => q("select * from knowledge_risk where workspace_id = $1", [workspace])), []);
    });

    test("clients cannot call the budget or summary functions", async () => {
      await assert.rejects(db.as("anon", null, (q) => q("select model_budget_left($1, 30)", [demo])), /permission denied/);
      await assert.rejects(db.as("authenticated", "u-ana", (q) => q("select apply_feature_summaries(1, '{}')")), /permission denied/);
    });
  });
});
