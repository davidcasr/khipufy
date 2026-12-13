import "server-only";
import { check, getEvidence, getGraph, isSystem, type Evidence, type GraphEdge, type GraphNode } from "./graph";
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
  from: GraphNode | null;
  evidence: Evidence[];
  path: GraphNode[];
};
export type Impact = {
  node: GraphNode;
  risk: "high" | "medium" | "low" | "none";
  systems: Hit[];
  /** Tables, queues, databases and externals reached on the way. */
  data: Hit[];
  features: Hit[];
  contacts: { person: Expert; system: string }[];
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
    const edge = (graph.around.get(found.id) ?? []).find(
      (e) => e.kind === row.via.at(-1) && from && (e.src === from.id || e.dst === from.id),
    );
    return [
      {
        node: found,
        severity: severityOf(change, row.depth, row.confidence),
        confidence: row.confidence,
        depth: row.depth,
        edge: edge ?? null,
        from,
        evidence: [],
        path,
      },
    ];
  });
  hits.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.confidence - a.confidence || a.node.name.localeCompare(b.node.name));
  const systems = hits.filter((h) => isSystem(h.node));
  const [evidence, contacts] = await Promise.all([
    getEvidence(scope, systems.flatMap((h) => h.edge?.id ?? [])),
    // The people of the changed system itself come first: they make or approve the change.
    getContacts(scope, [...(isSystem(node) ? [node.id] : []), ...systems.filter((h) => h.severity !== "check").map((h) => h.node.id)]),
  ]);
  for (const hit of systems) hit.evidence = (hit.edge && evidence.get(hit.edge.id)) || [];
  const breaks = systems.filter((h) => h.severity === "breaks").length;
  return {
    node,
    risk: systems.length === 0 ? "none" : breaks >= 2 ? "high" : breaks === 1 || systems.length > 2 ? "medium" : "low",
    systems,
    data: hits.filter((h) => h.node.layer === "system" && !isSystem(h.node)),
    features: hits.filter((h) => h.node.kind === "feature"),
    contacts,
    unsure: systems.filter((h) => h.severity === "check").length,
  };
}
