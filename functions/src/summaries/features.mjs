// What is kept of the features a model proposes: one name per thing, only what the business does, and a
// confidence that comes from the facts. The model decides the words; the code decides how sure they are.

export const slug = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

/** Words that models add or drop without changing what they name. */
const FILLERS = new Set("and feature flow functionality handling management manager module of operation orchestration process processing service storage system the workflow".split(" "));
const singular = (word) => (/ies$/.test(word) ? `${word.slice(0, -3)}y` : /[^aius]s$/.test(word) ? word.slice(0, -1) : word);

/** "Orders", "Order Processing" and "Order Management" are the same: order. */
export function canonical(name) {
  const words = slug(name).split("-").map(singular);
  const kept = words.filter((word) => !FILLERS.has(word));
  return (kept.length > 0 ? kept : words).join("-");
}

/** The known entry with the same meaning, so a second name never becomes a second node. */
export const findKnown = (known, name) => known.find((one) => canonical(one.name) === canonical(name));

/** Plumbing that is nobody's business feature. The model marks the rest: this is what it lets through. */
const PLUMBING =
  /\b(cardinality|container(ization| setup)?|docker|feature flags?|grpc|health ?checks?|instrumentation|kubernetes|memory pressure|open ?telemetry|prometheus|telemetry)\b/i;

export const isTechnical = ({ name, kind }) => kind === "technical" || PLUMBING.test(name);

/** Below 0.60 the map draws dots; from 0.60 to 0.79, dashes. A model's guess is never a solid line. */
const SUPPORT = { changes: 0.7, uses: 0.6, files: 0.55, readme: 0.45 };
const NO_SUPPORT = 0.35;
const SECOND_KIND = 0.05;

/** Facts kept per feature to show why it was inferred. More would not fit next to the confidence. */
const MAX_BASIS = 4;

/**
 * How much the facts support a feature, and which ones. The model says which ones made it think of it, and
 * only those that exist count: data the service changes says more than data it reads, and both more than the
 * name of a file. `basis` keeps the facts that counted, with their own names, so the app can show them.
 * @param {{name: string, basis?: string[]}} feature
 * @param {{changes: string[], uses: string[], files: string[], readme: string}} evidence see repoFacts
 * @returns {{confidence: number, basis: {kind: "changes" | "uses" | "file" | "readme", name?: string}[]}}
 */
export function supportOf({ name, basis = [] }, evidence) {
  const said = new Set(basis.map((one) => one.trim().toLowerCase()).filter(Boolean));
  const cited = (names) => names.filter((one) => said.has(one.toLowerCase()));
  const changes = cited(evidence.changes);
  const uses = cited(evidence.uses);
  const files = evidence.files.filter((path) => said.has(path.toLowerCase()) || said.has(path.split("/").at(-1).toLowerCase()));
  const readme = canonical(name).split("-").every((word) => evidence.readme.toLowerCase().includes(word));
  const found = [
    changes.length > 0 && SUPPORT.changes,
    uses.length > 0 && SUPPORT.uses,
    files.length > 0 && SUPPORT.files,
    readme && SUPPORT.readme,
  ].filter(Boolean);
  const facts = [
    ...changes.map((one) => ({ kind: "changes", name: one })),
    ...uses.map((one) => ({ kind: "uses", name: one })),
    ...files.map((one) => ({ kind: "file", name: one })),
  ];
  return {
    confidence: found.length === 0 ? NO_SUPPORT : Number((Math.max(...found) + (found.length > 1 ? SECOND_KIND : 0)).toFixed(2)),
    basis: [...new Map(facts.map((one) => [`${one.kind} ${one.name}`, one])).values()]
      .slice(0, readme ? MAX_BASIS - 1 : MAX_BASIS)
      .concat(readme ? [{ kind: "readme" }] : []),
  };
}

export const confidenceOf = (feature, evidence) => supportOf(feature, evidence).confidence;
