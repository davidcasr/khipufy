import "server-only";
import {
  getEvidence, getGraph, getSharedTables, isSystem, systemsBehind,
  type Basis, type Evidence, type Graph, type GraphEdge, type GraphNode, type SharedTable,
} from "./graph";
import { getExperts, type Expert } from "./people";
import type { Scope } from "./scope";

export type Relation = { edge: GraphEdge; other: GraphNode; outgoing: boolean; evidence: Evidence[] };
export type NodeView = {
  node: GraphNode;
  /** Links to other systems and data, the surest first. */
  relations: Relation[];
  features: GraphNode[];
  experts: Expert[];
  people: number;
  shared: SharedTable | null;
};

const byName = (a: GraphNode, b: GraphNode) => a.name.localeCompare(b.name);

function relationsOf(graph: Graph, id: string): Omit<Relation, "evidence">[] {
  return (graph.around.get(id) ?? []).map((edge) => {
    const outgoing = edge.src === id;
    return { edge, outgoing, other: graph.nodes.get(outgoing ? edge.dst : edge.src)! };
  });
}

export async function getNodeView(scope: Scope, id: string): Promise<NodeView | null> {
  const graph = await getGraph(scope);
  const node = graph.nodes.get(id);
  if (!node) return null;
  const all = relationsOf(graph, id);
  const links = all.filter((r) => r.other.layer === "system");
  const [evidence, { experts, people }, shared] = await Promise.all([
    getEvidence(scope, links.map((r) => r.edge.id)),
    getExperts(scope, id, 4),
    getSharedTables(scope),
  ]);
  const features = systemsBehind(graph, id).flatMap((system) =>
    relationsOf(graph, system).filter((r) => r.edge.kind === "implements").map((r) => r.other),
  );
  return {
    node,
    relations: links
      .map((r) => ({ ...r, evidence: evidence.get(r.edge.id) ?? [] }))
      .sort((a, b) => b.edge.confidence - a.edge.confidence || a.other.name.localeCompare(b.other.name)),
    features: [...new Set(features)].sort(byName),
    experts,
    people,
    shared: shared.find((t) => t.id === id) ?? null,
  };
}

export type FeatureItem = { id: string; name: string; domain: string | null; services: number };
export type FeatureView = {
  node: GraphNode;
  domain: GraphNode | null;
  /** Services that implement it, in the order they call each other. */
  services: { node: GraphNode; confidence: number; basis: Basis[] | null }[];
  data: { node: GraphNode; direct: boolean }[];
  experts: Expert[];
  /** Features that share a service with it. */
  related: GraphNode[];
};

const domainOf = (graph: Graph, id: string) =>
  relationsOf(graph, id).find((r) => r.outgoing && r.edge.kind === "part_of")?.other ?? null;

export function listFeatures(graph: Graph): FeatureItem[] {
  return [...graph.nodes.values()]
    .filter((n) => n.kind === "feature")
    .map((n) => ({
      id: n.id,
      name: n.name,
      domain: domainOf(graph, n.id)?.name ?? null,
      services: systemsBehind(graph, n.id).length,
    }))
    .sort((a, b) => b.services - a.services || a.name.localeCompare(b.name));
}

/** Callers before the services they call, and publishers before consumers. Cycles fall back to the name. */
function inCallOrder(graph: Graph, services: GraphNode[]): GraphNode[] {
  const members = new Set(services.map((s) => s.id));
  const before = new Map<string, Set<string>>(services.map((s) => [s.id, new Set()]));
  const link = (first: string, then: string) => {
    if (first !== then && members.has(first) && members.has(then)) before.get(then)!.add(first);
  };
  for (const edge of graph.edges) {
    if (edge.kind === "calls") link(edge.src, edge.dst);
    if (edge.kind === "consumes") {
      for (const other of graph.around.get(edge.dst) ?? []) if (other.kind === "publishes") link(other.src, edge.src);
    }
  }
  const pending = [...services].sort(byName);
  const ordered: GraphNode[] = [];
  while (pending.length) {
    const next = Math.max(0, pending.findIndex((s) => ![...before.get(s.id)!].some((id) => pending.some((p) => p.id === id))));
    ordered.push(...pending.splice(next, 1));
  }
  return ordered;
}

export async function getFeature(scope: Scope, id: string): Promise<FeatureView | null> {
  const graph = await getGraph(scope);
  const node = graph.nodes.get(id);
  if (node?.kind !== "feature") return null;
  const implementers = relationsOf(graph, id).filter((r) => r.edge.kind === "implements");
  const links = new Map(implementers.map((r) => [r.other.id, r.edge]));
  const data = new Map<string, { node: GraphNode; direct: boolean }>();
  for (const { other: service } of implementers) {
    for (const r of relationsOf(graph, service.id)) {
      if (r.other.layer !== "system" || isSystem(r.other) || r.edge.kind === "owns") continue;
      data.set(r.other.id, { node: r.other, direct: r.edge.direct === true || (data.get(r.other.id)?.direct ?? false) });
    }
  }
  const { experts } = await getExperts(scope, id, 4);
  const related = implementers.flatMap(({ other: service }) =>
    relationsOf(graph, service.id).filter((r) => r.edge.kind === "implements" && r.other.id !== id).map((r) => r.other),
  );
  return {
    node,
    domain: domainOf(graph, id),
    services: inCallOrder(graph, implementers.map((r) => r.other)).map((s) => ({ node: s, confidence: links.get(s.id)!.confidence, basis: links.get(s.id)!.basis })),
    data: [...data.values()].sort((a, b) => byName(a.node, b.node)),
    experts,
    related: [...new Set(related)].sort(byName),
  };
}
