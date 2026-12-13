// What a repo does and which business features it implements, written by a model from the graph
// the rules found. The model sees names, file paths and the README, never the source code.
import { generateText, Output } from "ai";
import { z } from "zod";
import { costOf } from "./model.mjs";

const MAX_PATHS = 200;
const MAX_README = 4000;
const MAX_FEATURES = 5;
const MAX_RULES = 4;
/** A model's guess is never shown as solid: under 0.8 the map draws it dashed or dotted. */
const MAX_CONFIDENCE = 0.75;

const text = z.object({ en: z.string(), es: z.string() });

const RepoAnswer = z.object({
  summary: text.describe("What the service does, for an engineer who joins the team. Two or three sentences."),
  features: z
    .array(
      z.object({
        name: z.string().describe("Business feature in English, 1 to 4 words, Title Case. Reuse a known name when it fits."),
        domain: z.string().describe("Business domain in English, 1 to 3 words, such as Orders or Payments."),
        summary: text.describe("What the feature does for the business, without jargon. One or two sentences."),
        confidence: z.number().min(0).max(1),
      }),
    )
    .describe(`Up to ${MAX_FEATURES} features. None for infrastructure or shared contracts.`),
});

/** Small models skip a language now and then: an incomplete text is dropped instead of failing them all. */
const looseText = z.object({ en: z.string().optional(), es: z.string().optional() });
const isComplete = (value) => Boolean(value?.en?.trim() && value.es?.trim());

const FeatureAnswer = z.object({
  features: z.array(
    z.object({
      key: z.string(),
      summary: text.describe("What the feature does, for engineers. Two sentences at most."),
      plain: looseText.optional().describe(
        "The same for product, QA and support: what the customer or the company gets, step by step. Two or three sentences, without names of services, tables or technologies.",
      ),
      rules: z
        .array(looseText)
        .optional()
        .describe(
          `Up to ${MAX_RULES} business rules that the facts prove, such as "An order is recorded in accounting after it is placed". One sentence each, in both languages. Say what happens in the business, not in the software: no services, tables, databases or records being updated. Empty when the facts prove none.`,
        ),
    }),
  ),
});

const SYSTEM = `You document a company's software for its engineers and its product people.
You get facts that static analysis found in one repository: its tables, calls, queues and files.
Describe only what the facts support. Do not invent endpoints, rules or numbers.
Write every text in English (en) and in neutral Latin American Spanish (es). Short, concrete sentences, no exclamation marks.
Keep names of services, tables and topics exactly as given.`;

export const slug = (name) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
const cleanText = ({ en, es }) => ({ en: clip(en.trim(), 800), es: clip(es.trim(), 800) });

/** One JSON value per feature: the technical text, the plain one and the rules (see nodes.summary). */
function featureSummary({ summary, plain, rules = [] }) {
  const { en: en_plain, es: es_plain } = isComplete(plain) ? cleanText(plain) : {};
  return { ...cleanText(summary), en_plain, es_plain, rules: rules.filter(isComplete).slice(0, MAX_RULES).map(cleanText) };
}

/** The facts of one scan, as plain lines. */
export function repoFacts({ fullName, graph, paths = [], readme = "" }) {
  const self = graph.nodes.find((n) => n.kind === "service" && n.owned) ?? graph.nodes.find((n) => n.kind === "repo");
  const name = (key) => graph.nodes.find((n) => n.key === key)?.name ?? key.split(":").slice(1).join(":");
  const list = (kind) =>
    graph.edges
      .filter((e) => e.kind === kind && e.src_key === self.key)
      .map((e) => name(e.dst_key))
      .sort();
  const facts = {
    repo: fullName,
    kind: self.kind === "service" ? `service written in ${self.props?.language}` : "repository without running code",
    owns_tables: list("owns"),
    writes_tables: list("writes"),
    reads_tables: list("reads"),
    calls_services: list("calls"),
    publishes_to: list("publishes"),
    consumes_from: list("consumes"),
    uses: list("uses"),
  };
  const lines = Object.entries(facts)
    .filter(([, value]) => (Array.isArray(value) ? value.length > 0 : value))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
  const files = paths.toSorted().slice(0, MAX_PATHS);
  return {
    node: { kind: self.kind, key: self.key },
    prompt: [
      ...lines,
      files.length > 0 && `files (${paths.length}${paths.length > files.length ? `, first ${files.length}` : ""}):\n${files.join("\n")}`,
      readme.trim() && `README (excerpt):\n${clip(readme.trim(), MAX_README)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

const usageOf = (modelId, usage) => ({
  model_id: modelId,
  input_tokens: usage.inputTokens ?? 0,
  output_tokens: usage.outputTokens ?? 0,
  cost_usd: costOf(modelId, usage),
});

/** Summary of the repo's service and the features it implements, ready for apply_summaries. */
export async function summarizeRepo({ model, modelId, facts, knownFeatures = [] }) {
  const known = knownFeatures.map((f) => f.name).sort();
  const { output, usage } = await generateText({
    model,
    system: SYSTEM,
    output: Output.object({ schema: RepoAnswer }),
    prompt: [facts.prompt, known.length > 0 && `Features already known in this company: ${known.join(", ")}`]
      .filter(Boolean)
      .join("\n\n"),
    maxOutputTokens: 1500,
    temperature: 0,
  });
  const byName = new Map(knownFeatures.map((f) => [slug(f.name), f]));
  const features = new Map();
  for (const feature of output.features.slice(0, MAX_FEATURES)) {
    const id = slug(feature.name);
    const domain = slug(feature.domain);
    if (!id || features.has(id)) continue;
    features.set(id, {
      key: byName.get(id)?.key ?? `feature:${id}`,
      name: byName.get(id)?.name ?? clip(feature.name.trim(), 60),
      domain_key: domain ? `domain:${domain}` : null,
      domain: clip(feature.domain.trim(), 40),
      summary: cleanText(feature.summary),
      confidence: Math.min(Math.max(feature.confidence, 0.3), MAX_CONFIDENCE),
    });
  }
  return { node: facts.node, summary: cleanText(output.summary), features: [...features.values()], usage: usageOf(modelId, usage) };
}

/**
 * Summary of each feature from every service that implements it, ready for apply_feature_summaries.
 * @param {{key: string, name: string, services: {name: string, summary: {en: string}, links?: string[]}[]}[]} features
 */
export async function summarizeFeatures({ model, modelId, features }) {
  if (features.length === 0) return null;
  const prompt = features
    .map((f) => [`feature ${f.key}: ${f.name}`, ...f.services.map((s) => `- ${s.name}: ${s.summary?.en ?? "no summary yet"}${s.links?.length ? ` Links: ${s.links.join(", ")}.` : ""}`)].join("\n"))
    .join("\n\n");
  const { output, usage } = await generateText({
    model,
    system: `${SYSTEM}\nNow summarize each business feature from the services that implement it, once for engineers and once in plain words. Product people will trust every sentence: leave out what a system like this usually does (stock, discounts, refunds, alerts) unless a fact names it. No rules is a good answer. Answer with the same keys.`,
    output: Output.object({ schema: FeatureAnswer }),
    prompt,
    maxOutputTokens: 900 * features.length,
    temperature: 0,
  });
  // Some answers drop the prefix of the key.
  const keyOf = (key) => features.find((f) => f.key === key || f.key === `feature:${key}`)?.key;
  return {
    features: output.features.filter((f) => keyOf(f.key)).map((f) => ({ key: keyOf(f.key), summary: featureSummary(f) })),
    usage: usageOf(modelId, usage),
  };
}

/**
 * Runs after a scan is saved. Spends nothing when summaries are off or the budget is used up,
 * and a failure here never fails the scan: the graph from the rules is already stored.
 * @param {object} store reads and writes of the backend (see backendStore)
 */
export async function summarizeScan({ store, ai, scanId, fullName, graph, paths, readme, log = console }) {
  if (!ai) return { skipped: "off" };
  if ((await store.budgetLeft()) <= 0) return { skipped: "budget" };
  const facts = repoFacts({ fullName, graph, paths, readme });
  const result = await summarizeRepo({ ...ai, facts, knownFeatures: await store.knownFeatures() });
  await store.saveRepo(scanId, result);
  if (result.features.length === 0 || (await store.budgetLeft()) <= 0) return { features: 0 };
  const context = await store.featureContext(result.features.map((f) => f.key));
  const features = await summarizeFeatures({ ...ai, features: context });
  if (features) await store.saveFeatures(scanId, features);
  log.log(JSON.stringify({ event: "summary_done", scanId, features: result.features.length }));
  return { features: result.features.length };
}
