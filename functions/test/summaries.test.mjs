import assert from "node:assert/strict";
import { test } from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import { scanRepo } from "../src/scanner/index.mjs";
import { canonical, confidenceOf, slug, supportOf } from "../src/summaries/features.mjs";
import { repoFacts, summarizeScan } from "../src/summaries/index.mjs";
import { backendStore } from "../src/summaries/store.mjs";
import { bedrockModel, costOf, priceOf } from "../src/summaries/model.mjs";

const usage = (input, output) => ({
  inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: output, text: output, reasoning: undefined },
});

/** A model that answers each call with the next JSON value and keeps the prompts it got. */
function mockModel(...answers) {
  const prompts = [];
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      prompts.push(JSON.stringify(prompt));
      const answer = answers[Math.min(prompts.length - 1, answers.length - 1)];
      return {
        content: [{ type: "text", text: JSON.stringify(answer) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: usage(1000, 200),
        warnings: [],
      };
    },
  });
  return { model, prompts };
}

/** The backend, in memory. */
function memoryStore({ budget = 5, known = [], domains = [] } = {}) {
  const saved = { repo: null, features: null };
  return {
    saved,
    budgetLeft: async () => budget,
    known: async () => ({ features: known, domains }),
    saveRepo: async (_, result) => void (saved.repo = result),
    saveFeatures: async (_, result) => void (saved.features = result),
    featureContext: async (keys) =>
      keys.map((key) => ({ key, name: key, services: [{ name: "checkout", summary: saved.repo.summary }] })),
  };
}

const checkout = scanRepo({
  fullName: "khipufy-demo/checkout",
  commitSha: "abc",
  files: [
    {
      path: "main.go",
      text: `payment := pb.NewPaymentServiceClient(conn) // secret-sauce
producer, _ := sarama.NewAsyncProducer(b, c)
msg := &sarama.ProducerMessage{Topic: "orders"}`,
    },
  ],
  commits: [],
  knownRepos: ["khipufy-demo/payment"],
});

const repoAnswer = {
  summary: { en: "Places orders.", es: "Crea las órdenes." },
  features: [
    { name: "Order Publishing", kind: "technical", domain: "Messaging", summary: { en: "Events.", es: "Eventos." }, basis: ["orders"] },
    { name: "Prometheus Bridge", kind: "business", domain: "Metrics", summary: { en: "Metrics.", es: "Métricas." }, basis: [] },
    { name: "Place Order", kind: "business", domain: "Order Management", summary: { en: "Buy the cart.", es: "Comprar el carrito." }, basis: ["orders", "payment"] },
    { name: "place orders", kind: "business", domain: "Orders", summary: { en: "dup", es: "dup" }, basis: ["main.go"] },
    { name: "Pago con tarjeta", kind: "business", domain: "Pagos", summary: { en: "Pay.", es: "Pagar." }, basis: ["a table that does not exist"] },
  ],
};

const featureAnswer = (key) => ({
  key,
  es_name: " Registro de pedidos ",
  summary: { en: "From checkout.", es: "Desde checkout." },
  plain: { en: "The customer buys the cart.", es: "El cliente compra el carrito." },
  rules: [{ en: "No Spanish" }, ...Array.from({ length: 6 }, (_, i) => ({ en: `Rule ${i}`, es: `Regla ${i}` }))],
});

test("facts: names and paths, never the source code", () => {
  const facts = repoFacts({ fullName: "khipufy-demo/checkout", graph: checkout, paths: ["main.go"], readme: "# Checkout\nTakes the cart." });
  assert.deepEqual(facts.node, { kind: "service", key: "service:checkout" });
  assert.match(facts.prompt, /calls_services: payment/);
  assert.match(facts.prompt, /publishes_to: orders/);
  assert.match(facts.prompt, /Takes the cart/);
  assert.doesNotMatch(facts.prompt, /secret-sauce|NewAsyncProducer/);
});

test("summaries of the repo and its features, without plumbing or repeated names, and their cost", async () => {
  const { model, prompts } = mockModel(repoAnswer, { features: [featureAnswer("place-order"), featureAnswer("feature:unknown")] });
  const store = memoryStore({ known: [{ key: "feature:pago-con-tarjeta", name: "Pago con tarjeta" }], domains: [{ key: "domain:orders", name: "Orders" }] });
  const result = await summarizeScan({
    store,
    ai: { model, modelId: "us.amazon.nova-lite-v1:0" },
    scanId: 7,
    fullName: "khipufy-demo/checkout",
    graph: checkout,
    paths: ["main.go"],
    log: { log() {} },
  });
  assert.deepEqual(result, { features: 2 });
  const { repo, features } = store.saved;
  assert.equal(repo.summary.es, "Crea las órdenes.");
  assert.deepEqual(
    repo.features.map((f) => [f.key, f.domain_key, f.confidence]),
    [
      ["feature:place-order", "domain:orders", 0.75],
      ["feature:pago-con-tarjeta", "domain:pagos", 0.35],
    ],
  );
  assert.deepEqual(repo.features[0].basis, [{ kind: "changes", name: "orders" }, { kind: "uses", name: "payment" }]);
  assert.deepEqual(repo.features[1].basis, []);
  // 1000 input and 200 output tokens on Nova Lite.
  assert.deepEqual(repo.usage, { model_id: "us.amazon.nova-lite-v1:0", input_tokens: 1000, output_tokens: 200, cost_usd: 0.00011 });
  assert.deepEqual(features.features.map((f) => f.key), ["feature:place-order"]);
  const [{ summary }] = features.features;
  assert.equal(summary.en, "From checkout.");
  assert.equal(summary.es_plain, "El cliente compra el carrito.");
  assert.equal(summary.es_name, "Registro de pedidos");
  assert.deepEqual(summary.rules.map((r) => r.en), ["Rule 0", "Rule 1", "Rule 2", "Rule 3"]);
  assert.match(prompts[0], /Features already known in this company: Pago con tarjeta/);
  assert.match(prompts[0], /Domains already known in this company: Orders/);
});

test("a repo without code has a summary and no features", async () => {
  const infra = scanRepo({
    fullName: "khipufy-demo/ledger-db", commitSha: "abc", commits: [], knownRepos: [],
    files: [{ path: "init.sql", text: "CREATE TABLE orders (id int);" }],
  });
  const { model } = mockModel(repoAnswer);
  const store = memoryStore();
  await summarizeScan({ store, ai: { model, modelId: "us.amazon.nova-lite-v1:0" }, scanId: 1, fullName: "khipufy-demo/ledger-db", graph: infra, paths: ["init.sql"], readme: "" });
  assert.equal(store.saved.repo.node.kind, "repo");
  assert.deepEqual(store.saved.repo.features, []);
});

test("nothing is spent when summaries are off or the budget is used up", async () => {
  const { model, prompts } = mockModel(repoAnswer);
  assert.deepEqual(await summarizeScan({ store: memoryStore(), ai: null, graph: checkout }), { skipped: "off" });
  const broke = memoryStore({ budget: 0 });
  assert.deepEqual(await summarizeScan({ store: broke, ai: { model, modelId: "m" }, graph: checkout }), { skipped: "budget" });
  assert.equal(prompts.length, 0);
});

test("the model is a setting: Claude or Nova, off without BEDROCK_MODEL_ID", () => {
  assert.equal(bedrockModel({}), null);
  const nova = bedrockModel({ BEDROCK_MODEL_ID: "us.amazon.nova-lite-v1:0", BEDROCK_REGION: "us-east-2" });
  assert.equal(nova.modelId, "us.amazon.nova-lite-v1:0");
  assert.equal(nova.model.modelId, "us.amazon.nova-lite-v1:0");
  const claude = bedrockModel({ BEDROCK_MODEL_ID: "us.anthropic.claude-haiku-4-5-20251001-v1:0", AWS_REGION: "us-east-2" });
  assert.equal(claude.model.provider, "amazon-bedrock");
});

test("prices: Nova and Haiku known, others from the environment or counted high", () => {
  assert.deepEqual(priceOf("us.amazon.nova-micro-v1:0", {}), [0.035, 0.14]);
  assert.deepEqual(priceOf("us.anthropic.claude-haiku-4-5-20251001-v1:0", {}), [1.1, 5.5]);
  assert.deepEqual(priceOf("us.anthropic.claude-x", { BEDROCK_PRICE_INPUT: "1", BEDROCK_PRICE_OUTPUT: "5" }), [1, 5]);
  assert.ok(costOf("us.anthropic.claude-x", { inputTokens: 1e6, outputTokens: 0 }, {}) >= 15);
});

test("names that mean the same are one", () => {
  for (const name of ["Orders", "Order Processing", "Order Management", "order service", "Order Flow Orchestration", "Order Storage"]) assert.equal(canonical(name), "order", name);
  assert.equal(canonical("Categories"), "category");
  assert.notEqual(canonical("Order Refunds"), canonical("Orders"));
  // Made only of fillers: it keeps them instead of matching everything.
  assert.equal(canonical("Process Management"), "process-management");
});

test("the confidence of a feature comes from facts that exist", () => {
  const evidence = { changes: ["accounting.order"], uses: ["quote"], files: ["src/charge.js"], readme: "Sends the confirmation email." };
  const of = (name, ...basis) => confidenceOf({ name, basis }, evidence);
  assert.equal(of("Billing", "accounting.order"), 0.7);
  assert.equal(of("Billing", "Accounting.Order", "quote"), 0.75);
  assert.equal(of("Shipping Costs", "quote"), 0.6);
  assert.equal(of("Card Payments", "charge.js"), 0.55);
  assert.equal(of("Email Confirmation"), 0.45);
  assert.equal(of("Loyalty Points", "loyalty.points"), 0.35);
});

test("a feature keeps the facts that backed it, with their own names", () => {
  const evidence = { changes: ["accounting.order"], uses: ["quote"], files: ["src/charge.js"], readme: "Card payments with a charge." };
  const { basis } = supportOf({ name: "Card Payments", basis: ["Accounting.Order", "charge.js", "made up"] }, evidence);
  assert.deepEqual(basis, [{ kind: "changes", name: "accounting.order" }, { kind: "file", name: "src/charge.js" }, { kind: "readme" }]);
  assert.deepEqual(supportOf({ name: "Loyalty Points", basis: ["loyalty.points"] }, evidence).basis, []);
});

test("slugs are stable across languages and accents", () => {
  assert.equal(slug("Facturación  Electrónica!"), "facturacion-electronica");
});

test("a service with many tables is read in requests that the firewall accepts", async () => {
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const service = { id: id(0), name: "backend", summary: {} };
  const feature = { id: id(1), key: "feature:visits", name: "Visits" };
  const tables = Array.from({ length: 130 }, (_, n) => ({ id: id(n + 10), name: `table_${n}` }));
  const lists = [];
  const admin = {
    from: (table) => {
      const filters = {};
      const query = {
        select: () => query,
        eq: () => query,
        in: (column, values) => ((filters[column] = values), lists.push(values), query),
        then: (resolve) => {
          const data = table === "nodes"
            ? filters.key ? [feature] : [service, ...tables].filter((n) => filters.id.includes(n.id))
            : filters.dst_id ? [{ src_id: service.id, dst_id: feature.id }] : tables.map((t) => ({ src_id: service.id, dst_id: t.id, kind: "writes" }));
          resolve({ data, error: null });
        },
      };
      return query;
    },
  };
  const [context] = await backendStore(admin, "ws").featureContext([feature.key]);
  assert.ok(lists.every((values) => values.length <= 40));
  assert.equal(context.services[0].links.length, 20);
  assert.ok(context.services[0].links.every((link) => /^writes table_\d+$/.test(link)));
});
