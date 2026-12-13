import "server-only";
import { check, getEvidence, getGraph, isSystem, type Evidence, type Graph, type GraphEdge, type GraphNode } from "./graph";
import { getContacts, type Expert } from "./people";
import type { Scope } from "./scope";

export const CHANGES = ["rename", "remove", "modify"] as const;
export type Change = (typeof CHANGES)[number];
export type Severity = "breaks" | "likely" | "check";
export type Hit = {
  node: GraphNode;
  severity: Severity;
  confidence: number;
  depth: number;
  /** The link it is reached by, and what is at the other end. */
  edge: GraphEdge | null;
  /** Every link to it, when there is more than one: a service can read and write the same table. */
  edges: GraphEdge[];
  from: GraphNode | null;
  evidence: Evidence[];
  path: GraphNode[];
  /** Who to talk to about it. Systems only. */
  contact: Expert | null;
};
/** People to tell, in order and without repeating them, with the system each one is asked about. */
export type Contact = { person: Expert; system: string };
const MAX_CONTACTS = 5;

export type Impact = {
  node: GraphNode;
  risk: "high" | "medium" | "low" | "none";
  systems: Hit[];
  /** Tables, queues, databases and externals reached on the way. */
  data: Hit[];
  features: Hit[];
  contacts: Contact[];
  /** The service in charge of what changes. Null when nobody is. */
  owner: { system: GraphNode; person: Expert | null } | null;
  unsure: number;
};

const ORDER: Record<Severity, number> = { breaks: 0, likely: 1, check: 2 };

/**
 * A link under 0.60 is never called broken: someone has to check it. What touches the node directly
 * breaks when it is renamed or removed; everything else is likely to be affected.
 */
function severityOf(change: Change, depth: number, confidence: number): Severity {
  if (confidence < 0.6) return "check";
  return depth === 1 && change !== "modify" ? "breaks" : "likely";
}

/**
 * A service answers for itself, a table has an owner, and a queue belongs to whoever publishes to it.
 * With several candidates the surest one wins, as in the table_access view.
 */
function ownerOf(graph: Graph, node: GraphNode): GraphNode | null {
  if (isSystem(node)) return node;
  const [edge] = (graph.around.get(node.id) ?? [])
    .filter((e) => e.dst === node.id && (e.kind === "owns" || e.kind === "publishes"))
    .sort((a, b) => b.confidence - a.confidence);
  return (edge && graph.nodes.get(edge.src)) ?? null;
}

type Row = { node_id: string; depth: number; confidence: number; via: string[]; path: string[] };

/** What breaks when a node changes, who to tell and which features are at stake. */
export async function getImpact(scope: Scope, nodeId: string, change: Change): Promise<Impact | null> {
  const [graph, answer] = await Promise.all([
    getGraph(scope),
    scope.client.rpc("impact", { start_id: nodeId, max_depth: 5, min_confidence: 0.3 }),
  ]);
  const node = graph.nodes.get(nodeId);
  if (!node) return null;
  const hits: Hit[] = (check(answer) as Row[]).flatMap((row) => {
    const found = graph.nodes.get(row.node_id);
    if (!found) return [];
    const path = row.path.flatMap((id) => graph.nodes.get(id) ?? []);
    const from = path.at(-2) ?? null;
    const links = (graph.around.get(found.id) ?? []).filter((e) => from && (e.src === from.id || e.dst === from.id));
    const edge = links.find((e) => e.kind === row.via.at(-1));
    const access = links.filter((e) => e.kind === "reads" || e.kind === "writes").sort((a, b) => a.kind.localeCompare(b.kind));
    return [
      {
        node: found,
        severity: severityOf(change, row.depth, row.confidence),
        confidence: row.confidence,
        depth: row.depth,
        edge: edge ?? null,
        edges: edge && access.includes(edge) ? access : edge ? [edge] : [],
        from,
        evidence: [],
        path,
        contact: null,
      },
    ];
  });
  hits.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.confidence - a.confidence || a.node.name.localeCompare(b.node.name));
  const systems = hits.filter((h) => isSystem(h.node));
  const owner = ownerOf(graph, node);
  const [evidence, people] = await Promise.all([
    getEvidence(scope, systems.flatMap((h) => h.edges.map((e) => e.id))),
    getContacts(scope, [...(owner ? [owner.id] : []), ...systems.map((h) => h.node.id)]),
  ]);
  for (const hit of systems) hit.evidence = hit.edges.flatMap((e) => evidence.get(e.id) ?? []);
  for (const hit of systems) hit.contact = people.get(hit.node.id) ?? null;
  // The owner comes first: they make or approve the change.
  const contacts = new Map<string, Contact>();
  for (const system of [...(owner ? [owner] : []), ...systems.filter((h) => h.severity !== "check").map((h) => h.node)]) {
    const person = people.get(system.id);
    if (person && !contacts.has(person.id)) contacts.set(person.id, { person, system: system.name });
  }
  const breaks = systems.filter((h) => h.severity === "breaks").length;
  return {
    node,
    risk: systems.length === 0 ? "none" : breaks >= 2 ? "high" : breaks === 1 || systems.length > 2 ? "medium" : "low",
    systems,
    data: hits.filter((h) => h.node.layer === "system" && !isSystem(h.node)),
    features: hits.filter((h) => h.node.kind === "feature"),
    contacts: [...contacts.values()].slice(0, MAX_CONTACTS),
    owner: owner && { system: owner, person: people.get(owner.id) ?? null },
    unsure: systems.filter((h) => h.severity === "check").length,
  };
}
