import "server-only";
import { getGraph, type Graph, type GraphNode, type NodeKind } from "./graph";
import { getImpact, type Impact } from "./impact";
import { getFeature, getNodeView, type FeatureView, type NodeView } from "./node";
import { findPerson, getExperts, plain, type Expert } from "./people";
import type { Scope } from "./scope";

/**
 * Answers questions by walking the graph, without a model: it finds the node a question names and
 * what is being asked about it. When it finds nothing it says so instead of guessing.
 */
export type Answer =
  | { type: "person"; person: { id: string; name: string } }
  | { type: "impact"; impact: Impact }
  | { type: "experts"; node: GraphNode; experts: Expert[]; people: number }
  | { type: "feature"; view: FeatureView }
  | { type: "explain"; view: NodeView }
  | { type: "unknown"; suggestions: GraphNode[] };

type Intent = "impact" | "experts" | "explain";

// Compared with plain(): lower case and without accents. A word matches by how it starts.
const IMPACT = /\b(break|rename|renam|remov|delet|drop|chang|modif|affect|impact|rompe|romp|renombr|elimin|borr|quit|cambi|afect)/;
const EXPERTS = /\b(who|whom|expert|knows|ask|quien|quienes|experto|sabe|conoce|pregunt)/;
const STOP = new Set(
  ("what when where which whom does this that with from have about work works working service services table tables feature features " +
    "how the and for who knows expert change changes breaks break rename remove between into depends uses used read reads write writes " +
    "que como cual cuales donde quien quienes sabe conoce funciona funcionan servicio servicios tabla tablas funcionalidad para por con " +
    "los las del una uno esta este cambio cambia rompe rompen renombro elimino entre depende usa usan lee leen escribe escriben")
    .split(" "),
);
const PREFERRED: Record<Intent, NodeKind[]> = {
  impact: ["table", "topic", "service"],
  experts: ["service", "feature"],
  explain: ["feature", "service"],
};

const words = (text: string) => text.split(" ").filter((w) => w.length > 3 && !STOP.has(w));
/** "payments" and "payment", "pagos" and "pago": same start, almost the same length. */
const alike = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) > 3 && Math.abs(a.length - b.length) < 4 && (a.startsWith(b) || b.startsWith(a)));

function score(node: GraphNode, question: string, asked: string[], intent: Intent): number {
  const name = plain(node.name);
  const last = plain(node.name.split(".").at(-1)!);
  const padded = ` ${question} `;
  const preference = PREFERRED[intent].indexOf(node.kind);
  const bonus = preference < 0 ? 0 : 3 - preference;
  if (padded.includes(` ${name} `)) return 100 + name.length + bonus;
  if (last !== name && padded.includes(` ${last} `)) return 60 + last.length + bonus;
  const parts = words(name);
  const named = parts.filter((part) => asked.some((word) => alike(word, part))).length;
  const summary = words(plain(`${node.summary.en ?? ""} ${node.summary.es ?? ""}`));
  const mentioned = asked.filter((word) => summary.some((part) => alike(word, part))).length;
  if (named === 0 && mentioned === 0) return 0;
  return (parts.length ? (30 * named) / parts.length : 0) + 5 * mentioned + bonus;
}

/** Enough to answer. Below it the best matches are only suggestions. */
const SURE = 15;

export function rankNodes(graph: Graph, question: string, intent: Intent = "explain") {
  const asked = words(question);
  return [...graph.nodes.values()]
    .filter((node) => node.kind !== "domain")
    .map((node) => ({ node, points: score(node, question, asked, intent) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points || a.node.name.localeCompare(b.node.name));
}

export type Named = { type: "node"; node: GraphNode } | { type: "person"; person: { id: string; name: string } };

/** A text that is only a name. The search bar jumps to it instead of asking. */
export async function findNamed(scope: Scope, text: string): Promise<Named | null> {
  const name = plain(text);
  const { nodes } = await getGraph(scope);
  const node = [...nodes.values()].find((n) => n.kind !== "domain" && plain(n.name) === name);
  if (node) return { type: "node", node };
  const person = await findPerson(scope, name);
  return person && plain(person.name) === name ? { type: "person", person } : null;
}

export async function ask(scope: Scope, text: string): Promise<Answer> {
  const question = plain(text);
  const graph = await getGraph(scope);
  const intent: Intent = IMPACT.test(question) ? "impact" : EXPERTS.test(question) ? "experts" : "explain";
  const ranked = rankNodes(graph, question, intent);
  const best = ranked[0];
  if (!best || best.points < 100) {
    const person = await findPerson(scope, question);
    if (person) return { type: "person", person };
  }
  if (!best || best.points < SURE) return { type: "unknown", suggestions: ranked.slice(0, 4).map(({ node }) => node) };

  const { node } = best;
  if (intent === "impact") return { type: "impact", impact: (await getImpact(scope, node.id, "rename"))! };
  if (intent === "experts") return { type: "experts", node, ...(await getExperts(scope, node.id, 5)) };
  if (node.kind === "feature") return { type: "feature", view: (await getFeature(scope, node.id))! };
  return { type: "explain", view: (await getNodeView(scope, node.id))! };
}

/** Questions this graph can answer, for the chips of the home and the ask screens. */
export function exampleNodes(graph: Graph): { table?: GraphNode; service?: GraphNode; feature?: GraphNode } {
  const neighbors = (node: GraphNode) => new Set((graph.around.get(node.id) ?? []).map((e) => (e.src === node.id ? e.dst : e.src))).size;
  const most = (kind: NodeKind) =>
    [...graph.nodes.values()]
      .filter((n) => n.kind === kind)
      .sort((a, b) => neighbors(b) - neighbors(a) || a.name.localeCompare(b.name))[0];
  // A feature is the model's guess: the example is the surest one, so the first thing people open holds up.
  const surest = [...graph.nodes.values()]
    .filter((n) => n.kind === "feature")
    .sort((a, b) => b.confidence - a.confidence || neighbors(b) - neighbors(a) || a.name.localeCompare(b.name))[0];
  return { table: most("table"), service: most("service"), feature: surest };
}
