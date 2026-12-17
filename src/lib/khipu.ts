import type { GraphEdge, GraphNode, NodeKind } from "./graph";
import type { Risk } from "./people";

/** More rows than this stop being readable. What does not fit is counted under the drawing. */
export const MAX_ROWS = 8;
const MAX_TAKEAWAYS = 5;

/** direct: skips the owner of the table. no_owner: a table nobody owns. */
export type KnotState = "direct" | "no_owner";
export type Knot = {
  id: string;
  name: string;
  kind: NodeKind;
  state: KnotState | null;
  /** It defines the table or the database, such as an infrastructure repo, but nothing shows that it uses it. */
  creates: boolean;
  confidence: number;
};
export type Pendant = {
  id: string;
  name: string;
  risk: Risk | null;
  /** Tables, queues and databases it touches. */
  data: Knot[];
  features: number;
  /** People with recent work on it. Null when the history names nobody. */
  active: number | null;
};
/** The same row is the same thing in every cord. */
export type Row = Pick<Knot, "id" | "name" | "kind">;
/** Why a system needs a look: tables reached without their owner, nobody active, or one person holding it. */
export type Takeaway = { id: string; name: string; tables: number; people: "gone" | "alone" | null; contact: Contact | null };
/** Someone active to ask. `via` is the neighbor they know, when nobody active knows the system itself. */
export type Contact = { id: string; name: string; via: string | null };
export type Khipu = { pendants: Pendant[]; rows: Row[]; hidden: number; takeaways: Takeaway[] };

type Known = { nodeId: string; id: string; name: string; active: boolean; score: number };

const DATA: NodeKind[] = ["table", "topic", "database"];
const RISKS: (Risk | null)[] = ["high", "medium", "low", null];
/** Direct access says more than a table without owner, that more than plain use, and any use more than creating it. */
const weight = ({ state, creates, confidence }: Knot) =>
  (state === "direct" ? 6 : state === "no_owner" ? 4 : creates ? 0 : 2) + confidence;
const directs = (p: Pendant) => p.data.filter((k) => k.state === "direct").length;

/** Data that several systems share or that someone reaches without its owner: the rest is no risk. */
function rowsOf(pendants: Pendant[]): Row[] {
  const seen = new Map<string, { row: Row; cords: number; direct: number }>();
  for (const { data } of pendants) {
    for (const { id, name, kind, state, creates } of data) {
      const known = seen.get(id) ?? { row: { id, name, kind }, cords: 0, direct: 0 };
      known.cords += Number(!creates);
      known.direct += Number(state === "direct");
      seen.set(id, known);
    }
  }
  return [...seen.values()]
    .filter((s) => s.cords > 1 || s.direct > 0)
    .sort((a, b) => b.direct - a.direct || b.cords - a.cords || a.row.name.localeCompare(b.row.name))
    .slice(0, MAX_ROWS)
    .map((s) => s.row);
}

/** Whoever is active and knows the system best, or else the systems that share its data. */
function contactOf(cord: Pendant, pendants: Pendant[], people: Known[]): Contact | null {
  const best = (of: Pendant[]) => {
    const names = new Map(of.map((p) => [p.id, p.name]));
    return people.filter((k) => k.active && names.has(k.nodeId)).sort((a, b) => b.score - a.score)[0];
  };
  const own = best([cord]);
  if (own) return { id: own.id, name: own.name, via: null };
  const used = new Set(cord.data.filter((k) => !k.creates).map((k) => k.id));
  const near = pendants.filter((p) => p !== cord && p.data.some((k) => !k.creates && used.has(k.id)));
  const other = best(near);
  return other ? { id: other.id, name: other.name, via: near.find((p) => p.id === other.nodeId)!.name } : null;
}

/** One pendant per system, the ones at risk first, and the rows their knots sit on. */
export function tieKnots({ nodes, edges, people, risk }: {
  nodes: Iterable<GraphNode>;
  edges: GraphEdge[];
  people: Known[];
  risk: Map<string, Risk>;
}): Khipu {
  const byId = new Map([...nodes].map((n) => [n.id, n]));
  const cords = new Map<string, Pendant>();
  for (const n of byId.values()) {
    if (n.kind !== "service" && n.kind !== "repo") continue;
    cords.set(n.id, { id: n.id, name: n.name, risk: risk.get(n.id) ?? null, data: [], features: 0, active: null });
  }
  for (const edge of edges) {
    const other = byId.get(edge.dst);
    const cord = cords.get(edge.src);
    if (!other || !cord) continue;
    if (edge.kind === "implements") cord.features += 1;
    if (!DATA.includes(other.kind)) continue;
    const touches = edge.kind === "reads" || edge.kind === "writes";
    const state = !touches || edge.direct === false ? null : edge.direct ? "direct" : "no_owner";
    // Reading and writing the same table is one knot, with the state that matters most.
    const creates = edge.kind === "owns";
    const knot: Knot = { id: other.id, name: other.name, kind: other.kind, state, creates, confidence: edge.confidence };
    const tied = cord.data.find((k) => k.id === other.id);
    if (!tied) cord.data.push(knot);
    else if (weight(knot) > weight(tied)) Object.assign(tied, knot);
  }
  const known = [...people];
  for (const { nodeId, active } of known) {
    const cord = cords.get(nodeId);
    if (cord) cord.active = (cord.active ?? 0) + Number(active);
  }
  const pendants = [...cords.values()].sort(
    (a, b) => RISKS.indexOf(a.risk) - RISKS.indexOf(b.risk) || directs(b) - directs(a) || a.name.localeCompare(b.name),
  );
  const takeaways = pendants
    .map((p): Takeaway => {
      // With someone active, high risk means that one person holds half of it and that person is inactive.
      const people = p.active === 0 ? "gone" : p.risk === "high" ? "alone" : null;
      return { id: p.id, name: p.name, tables: directs(p), people, contact: contactOf(p, pendants, known) };
    })
    .filter((t) => t.tables > 0 || t.people)
    // Both problems at once come first.
    .sort((a, b) => Number(b.tables > 0 && b.people !== null) - Number(a.tables > 0 && a.people !== null) || b.tables - a.tables)
    .slice(0, MAX_TAKEAWAYS);
  const rows = rowsOf(pendants);
  const touched = new Set(pendants.flatMap((p) => p.data.map((knot) => knot.id)));
  return { pendants, rows, hidden: touched.size - rows.length, takeaways };
}
