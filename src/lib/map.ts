import "server-only";
import { getEvidence, getGraph, getSharedTables, type Basis, type Evidence, type NodeKind, type SharedTable, type Text2 } from "./graph";
import { tieKnots, type Khipu } from "./khipu";
import { getKnowledgeRisk, getMainPeople } from "./people";
import type { Scope } from "./scope";

export const LAYERS = ["system", "product", "people"] as const;
export type MapLayer = (typeof LAYERS)[number];
export type MapNode = { id: string; kind: NodeKind; name: string; repo: string | null; summary: Text2 };
export type MapEdge = {
  id: string;
  src: string;
  dst: string;
  /** An edge kind of the graph, or "knows" between a person and a system. */
  kind: string;
  /** Null for people: how much they know is not a confidence. */
  confidence: number | null;
  method: string;
  direct: boolean | null;
  /** Links the model made: the facts behind them (see GraphEdge). */
  basis: Basis[] | null;
  evidence: Evidence[];
};
export type MapData = {
  layer: MapLayer;
  nodes: MapNode[];
  edges: MapEdge[];
  shared: SharedTable[];
  /** People who know each system best. */
  experts: Record<string, { id: string; name: string; active: boolean }[]>;
};

/** More people than this per system turn the layer into a wall of cords. */
const PEOPLE_PER_SYSTEM = 3;

const KINDS: Record<MapLayer, NodeKind[]> = {
  system: ["service", "repo", "topic", "table", "database", "external"],
  product: ["service", "repo", "feature", "domain"],
  people: ["service", "repo"],
};

type Links = Awaited<ReturnType<typeof getMainPeople>>;

const knowsEdges = (links: Links): MapEdge[] =>
  links.map((l) => ({
    id: `${l.id}:${l.nodeId}`, src: l.id, dst: l.nodeId, kind: "knows", confidence: null, method: "git", direct: null, basis: null, evidence: [],
  }));

const personNodes = (links: Links): MapNode[] =>
  [...new Map(links.map((l) => [l.id, l.name]))].map(([id, name]) => ({ id, name, kind: "person", repo: null, summary: {} }));

function expertsBySystem(links: Links) {
  const experts: MapData["experts"] = {};
  for (const k of links) (experts[k.nodeId] ??= []).push({ id: k.id, name: k.name, active: k.active });
  return experts;
}

export type KhipuData = Pick<MapData, "nodes" | "edges" | "shared" | "experts"> & Khipu;

/** The three layers at once, as cords and knots. */
export async function getKhipu(scope: Scope): Promise<KhipuData> {
  const [graph, shared, everyone, risk] = await Promise.all([
    getGraph(scope),
    getSharedTables(scope),
    getMainPeople(scope, Infinity),
    getKnowledgeRisk(scope),
  ]);
  const people = everyone.filter((l) => graph.nodes.has(l.nodeId));
  // The knots count everyone; the details name the best ones. They come sorted, best first.
  const taken = new Map<string, number>();
  const links = people.filter((l) => {
    const place = taken.get(l.nodeId) ?? 0;
    taken.set(l.nodeId, place + 1);
    return place < PEOPLE_PER_SYSTEM;
  });
  const evidence = await getEvidence(scope, graph.edges.map((e) => e.id));
  return {
    nodes: [...[...graph.nodes.values()].map(({ id, kind, name, repo, summary }) => ({ id, kind, name, repo, summary })), ...personNodes(links)],
    edges: [...graph.edges.map((e) => ({ ...e, evidence: evidence.get(e.id) ?? [] })), ...knowsEdges(links)],
    shared,
    experts: expertsBySystem(links),
    ...tieKnots({ nodes: graph.nodes.values(), edges: graph.edges, people, risk: new Map(risk.map((r) => [r.id, r.risk])) }),
  };
}

/** One layer of the graph, ready to draw. */
export async function getMap(scope: Scope, layer: MapLayer): Promise<MapData> {
  const [graph, shared, knowledge] = await Promise.all([
    getGraph(scope),
    getSharedTables(scope),
    getMainPeople(scope, PEOPLE_PER_SYSTEM),
  ]);
  let nodes: MapNode[] = [...graph.nodes.values()].filter((n) => KINDS[layer].includes(n.kind));
  const ids = new Set(nodes.map((n) => n.id));
  const inside = graph.edges.filter((e) => ids.has(e.src) && ids.has(e.dst));
  let edges: MapEdge[];
  if (layer === "people") {
    const links = knowledge.filter((k) => ids.has(k.nodeId));
    nodes = [...nodes, ...personNodes(links)];
    edges = knowsEdges(links);
  } else {
    const drawn = layer === "product" ? inside.filter((e) => e.kind === "implements" || e.kind === "part_of") : inside;
    const evidence = layer === "system" ? await getEvidence(scope, drawn.map((e) => e.id)) : new Map<string, Evidence[]>();
    edges = drawn.map((e) => ({ ...e, evidence: evidence.get(e.id) ?? [] }));
  }
  const linked = new Set(edges.flatMap((e) => [e.src, e.dst]));
  return {
    layer,
    nodes: nodes
      // A system with no feature, or nobody behind it, only adds noise to the other two layers.
      .filter((n) => layer === "system" || linked.has(n.id))
      .map(({ id, kind, name, repo, summary }) => ({ id, kind, name, repo, summary })),
    edges,
    shared: layer === "system" ? shared : [],
    experts: expertsBySystem(knowledge),
  };
}
