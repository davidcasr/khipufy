import "server-only";
import { getGraph, isSystem, systemsBehind, type Graph, type GraphNode, type NodeKind } from "./graph";
import { getExperts } from "./people";
import type { Scope } from "./scope";

type Ref = { id: string; kind: NodeKind; name: string };
/**
 * One node seen in the three layers at once: the features and domains it belongs to, the services and data
 * behind it, and who knows it. Plain data, so it also travels to the browser with an answer of the chat.
 */
export type Layers = {
  node: Ref;
  features: Ref[];
  domains: Ref[];
  services: Ref[];
  data: (Ref & { direct: boolean })[];
  people: { id: string; name: string; commits: number; reviews: number; active: boolean }[];
  /** What did not fit, per list. */
  more: { features: number; services: number; data: number; people: number };
};

/** One card has room for this many per list. The full screens have the rest. */
const MAX_PER_LIST = 5;

const ref = ({ id, kind, name }: GraphNode): Ref => ({ id, kind, name });
const byName = (a: Ref, b: Ref) => a.name.localeCompare(b.name);

function linked(graph: Graph, ids: string[], kind: string, outgoing: boolean): GraphNode[] {
  const found = ids.flatMap((id) =>
    (graph.around.get(id) ?? [])
      .filter((e) => e.kind === kind && (outgoing ? e.src === id : e.dst === id))
      .map((e) => graph.nodes.get(outgoing ? e.dst : e.src)!),
  );
  return [...new Set(found)];
}

/** The data a set of services touches. A table asked about is the data itself. */
function dataOf(graph: Graph, node: GraphNode, services: string[]) {
  const data = new Map<string, Layers["data"][number]>();
  const subject = node.layer === "system" && !isSystem(node);
  for (const id of services) {
    for (const edge of graph.around.get(id) ?? []) {
      if (edge.kind === "contains") continue;
      const other = graph.nodes.get(edge.src === id ? edge.dst : edge.src)!;
      if (other.layer !== "system" || isSystem(other) || (subject && other.id !== node.id)) continue;
      const direct = edge.direct === true || (data.get(other.id)?.direct ?? false);
      data.set(other.id, { ...ref(other), direct });
    }
  }
  if (subject && !data.has(node.id)) data.set(node.id, { ...ref(node), direct: false });
  return [...data.values()].sort((a, b) => Number(b.direct) - Number(a.direct) || byName(a, b));
}

export async function getLayers(scope: Scope, id: string): Promise<Layers | null> {
  const graph = await getGraph(scope);
  const node = graph.nodes.get(id);
  if (!node) return null;
  const systems = systemsBehind(graph, id).map((one) => graph.nodes.get(one)!);
  const features =
    node.kind === "feature" ? [node] : node.kind === "domain" ? linked(graph, [id], "part_of", false) : linked(graph, systems.map((s) => s.id), "implements", true);
  const domains = node.kind === "domain" ? [node] : linked(graph, features.map((f) => f.id), "part_of", true);
  const { experts, people } = await getExperts(scope, id, MAX_PER_LIST);
  const data = dataOf(graph, node, systems.map((s) => s.id));
  const cut = <T>(list: T[]) => list.slice(0, MAX_PER_LIST);
  const sorted = (list: GraphNode[]) => list.map(ref).sort(byName);
  return {
    node: ref(node),
    features: cut(sorted(features)),
    domains: sorted(domains),
    services: cut(sorted(systems)),
    data: cut(data),
    people: experts.map(({ id: person, name, commits, reviews, active }) => ({ id: person, name, commits, reviews, active })),
    more: {
      features: Math.max(0, features.length - MAX_PER_LIST),
      services: Math.max(0, systems.length - MAX_PER_LIST),
      data: Math.max(0, data.length - MAX_PER_LIST),
      people: Math.max(0, people - experts.length),
    },
  };
}
