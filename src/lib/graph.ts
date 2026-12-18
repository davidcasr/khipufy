import "server-only";
import { format, type Dictionary } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { oncePerScope, type Scope } from "./scope";

export type Text2 = { en?: string; es?: string };
/** Features also say the same without jargon, and the business rules behind them. */
/** es_name: the name of a feature in Spanish, from scans after 18 Dec 2026. The name in the code stays in `name` of the row. */
export type Summary = Text2 & { en_plain?: string; es_plain?: string; rules?: Text2[]; es_name?: string };
export type NodeKind =
  | "service"
  | "repo"
  | "topic"
  | "table"
  | "database"
  | "external"
  | "feature"
  | "domain"
  | "person";
export type Layer = "system" | "product" | "people";
export type EdgeKind =
  | "calls"
  | "publishes"
  | "consumes"
  | "reads"
  | "writes"
  | "owns"
  | "uses"
  | "contains"
  | "implements"
  | "part_of";
export type GraphNode = {
  id: string;
  kind: NodeKind;
  layer: Layer;
  name: string;
  repoId: string | null;
  /** Full name of its repo on GitHub. */
  repo: string | null;
  language: string | null;
  summary: Summary;
  confidence: number;
};
/** A fact the model cited for a feature, kept only when it exists in the repo (functions/src/summaries/features.mjs). */
export type Basis = { kind: "changes" | "uses" | "file" | "readme"; name?: string };
export type GraphEdge = {
  id: string;
  src: string;
  dst: string;
  kind: EdgeKind;
  confidence: number;
  method: string;
  /** reads and writes only: true when the service skips the table's owner, null when the owner is unknown. */
  direct: boolean | null;
  /** Links the model made: the facts behind them. Null for rule links, and for model links from older scans. */
  basis: Basis[] | null;
};
export type Graph = {
  /** Everything but people. */
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
  /** Edges that touch a node, in either direction. */
  around: Map<string, GraphEdge[]>;
};

/** Far above the demo (16 repos). A bigger company gets the first rows: this is for MVP sizes. */
export const MAX_ROWS = 5000;
/**
 * Ids travel in the URL of the request, so long lists go in parts. The firewall of Amplify blocks a query over
 * 2048 bytes, and each id takes 39. The local backend has no firewall, so this only fails once deployed.
 */
const IDS_PER_REQUEST = 40;

type Answer<T> = { data: T; error: { code?: string } | null };

export function check<T>({ data, error }: Answer<T>): NonNullable<T> {
  if (error || data === null) throw new Error(`Database read failed: ${error?.code ?? "no data"}`);
  return data as NonNullable<T>;
}

export async function inParts<T>(ids: string[], read: (part: string[]) => PromiseLike<Answer<T[] | null>>): Promise<T[]> {
  const parts = Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) =>
    ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST),
  );
  return (await Promise.all(parts.map(async (part) => check(await read(part))))).flat();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isNodeId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Systems and product of a workspace, and how they connect. Read once per request. */
export const getGraph = oncePerScope(async ({ client, workspaceId, repos }: Scope): Promise<Graph> => {
  const [nodeRows, edgeRows, access, locale] = await Promise.all([
    client
      .from("nodes")
      .select("id, kind, layer, name, repo_id, summary, props, confidence")
      .eq("workspace_id", workspaceId)
      .neq("kind", "person")
      .order("name")
      .limit(MAX_ROWS),
    client
      .from("edges")
      .select("id, src_id, dst_id, kind, confidence, method, props")
      .eq("workspace_id", workspaceId)
      .limit(MAX_ROWS),
    client
      .from("table_access")
      .select("table_id, service_id, access, is_direct")
      .eq("workspace_id", workspaceId)
      .limit(MAX_ROWS),
    getLocale(),
  ]);
  const repoNames = new Map(repos.map((repo) => [repo.id, repo.name]));
  const all = check(nodeRows);
  // A service speaks for its repo. Only repos without one (contracts, infrastructure) count as nodes.
  const withService = new Set(all.filter((n) => n.kind === "service").map((n) => n.repo_id));
  const languages = new Map(all.filter((n) => n.kind === "repo").map((n) => [n.repo_id, n.props?.language ?? null]));
  const nodes = new Map<string, GraphNode>();
  for (const n of all) {
    if (n.kind === "repo" && withService.has(n.repo_id)) continue;
    nodes.set(n.id, {
      id: n.id,
      kind: n.kind,
      layer: n.layer,
      // A feature shows its name in the language of the page when the scan wrote one.
      name: (locale === "es" && n.kind === "feature" && n.summary?.es_name) || n.name,
      repoId: n.repo_id,
      repo: n.repo_id ? (repoNames.get(n.repo_id) ?? null) : null,
      language: n.repo_id ? (languages.get(n.repo_id) ?? null) : null,
      summary: n.summary ?? {},
      confidence: n.confidence,
    });
  }
  const direct = new Map<string, boolean | null>(
    check(access).map((a) => [`${a.service_id} ${a.access} ${a.table_id}`, a.is_direct]),
  );
  const edges: GraphEdge[] = check(edgeRows)
    .filter((e) => nodes.has(e.src_id) && nodes.has(e.dst_id))
    .map((e) => ({
      id: e.id,
      src: e.src_id,
      dst: e.dst_id,
      kind: e.kind,
      confidence: e.confidence,
      method: e.method,
      direct: direct.get(`${e.src_id} ${e.kind} ${e.dst_id}`) ?? null,
      basis: e.method === "llm" && Array.isArray(e.props?.basis) ? e.props.basis : null,
    }));
  const around = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    for (const id of [edge.src, edge.dst]) around.set(id, [...(around.get(id) ?? []), edge]);
  }
  return { nodes, edges, around };
});

export const isSystem = (node: GraphNode) => node.kind === "service" || node.kind === "repo";

/** A file and line behind a link: where it is, what was found there and in which commit. */
export type Evidence = { label: string; href: string | null; why: string | null; commit: string | null };
const EVIDENCE_PER_EDGE = 3;
const SHORT_SHA = 7;

/** What the rule that found a link saw in that line: "SQL UPDATE", "HTTP call". */
function whyFound(extractor: string, op: unknown, t: Dictionary["app"]["evidence"]["found"]): string | null {
  if (extractor === "sql") return typeof op === "string" && op ? format(t.sql, { op }) : t.sqlAny;
  return t[extractor as keyof typeof t] ?? null;
}

/** File and line behind each edge, with its address on GitHub. The demo repos are not on GitHub. */
export async function getEvidence(scope: Scope, edgeIds: string[]): Promise<Map<string, Evidence[]>> {
  const [rows, { app }] = await Promise.all([
    inParts(edgeIds, (ids) =>
      scope.client
        .from("evidence")
        .select("edge_id, repo_id, path, line_start, commit_sha, extractor, detail")
        .in("edge_id", ids)
        .order("path")
        .limit(MAX_ROWS),
    ),
    getText(),
  ]);
  const repoNames = new Map(scope.repos.map((repo) => [repo.id, repo.name]));
  const proofs = new Map<string, Evidence[]>();
  for (const row of rows) {
    const list = proofs.get(row.edge_id) ?? [];
    const label = row.line_start ? `${row.path}:${row.line_start}` : row.path;
    if (list.length >= EVIDENCE_PER_EDGE || list.some((e) => e.label === label)) continue;
    const repo = repoNames.get(row.repo_id);
    const path = String(row.path).split("/").map(encodeURIComponent).join("/");
    const linked = !scope.demo && repo && row.commit_sha;
    list.push({
      label,
      href: linked ? `https://github.com/${repo}/blob/${row.commit_sha}/${path}${row.line_start ? `#L${row.line_start}` : ""}` : null,
      why: whyFound(row.extractor, row.detail?.op, app.evidence.found),
      commit: /^[0-9a-f]{7,40}$/i.test(row.commit_sha ?? "") ? row.commit_sha.slice(0, SHORT_SHA) : null,
    });
    proofs.set(row.edge_id, list);
  }
  return proofs;
}

export type TableState = "direct" | "no_owner" | "shared";
export type SharedTable = {
  id: string;
  name: string;
  owner: string | null;
  repos: number;
  writerRepos: number;
  directServices: number;
  state: TableState;
};

/** Tables used by more than one repo. The ones reached without the owner's API come first. */
export const getSharedTables = oncePerScope(async (scope: Scope): Promise<SharedTable[]> => {
  const [graph, rows] = await Promise.all([
    getGraph(scope),
    scope.client
      .from("shared_tables")
      .select("table_id, name, owner_repo, repos, writer_repos, direct_services, state")
      .eq("workspace_id", scope.workspaceId),
  ]);
  const owners = new Map([...graph.nodes.values()].filter(isSystem).map((n) => [n.repoId, n.name]));
  return check(rows)
    .map((t) => ({
      id: t.table_id,
      name: t.name,
      owner: owners.get(t.owner_repo) ?? null,
      repos: t.repos,
      writerRepos: t.writer_repos,
      directServices: t.direct_services,
      state: t.state,
    }))
    .sort((a, b) => b.directServices - a.directServices || b.writerRepos - a.writerRepos || a.name.localeCompare(b.name));
});

/** Below this a link is a guess that someone has to check: it never names who breaks or who knows. */
export const UNSURE = 0.6;

/**
 * What knows about a node: a feature through its services, a table through whoever touches it.
 * Links under UNSURE are left out, so a shared repo that only might touch a table (infrastructure, say)
 * does not bring its whole team into the experts of that table.
 */
export function systemsBehind(graph: Graph, id: string): string[] {
  const node = graph.nodes.get(id);
  if (!node) return [];
  if (isSystem(node)) return [id];
  const around = (graph.around.get(id) ?? []).filter((e) => e.confidence >= UNSURE);
  if (node.kind === "domain") {
    return [...new Set(around.filter((e) => e.kind === "part_of").flatMap((e) => systemsBehind(graph, e.src)))];
  }
  const neighbors = around.map((e) => (e.src === id ? e.dst : e.src));
  return [...new Set(neighbors)].filter((other) => isSystem(graph.nodes.get(other)!));
}

/** The system that owns a table or publishes to a queue; a system owns itself. */
export function ownerOf(graph: Graph, node: GraphNode): GraphNode | null {
  if (isSystem(node)) return node;
  const [edge] = (graph.around.get(node.id) ?? [])
    .filter((e) => e.dst === node.id && (e.kind === "owns" || e.kind === "publishes"))
    .sort((a, b) => b.confidence - a.confidence);
  return (edge && graph.nodes.get(edge.src)) ?? null;
}

/** Labels for search lists: everything someone can pick, grouped by kind. */
export type Target = { id: string; kind: NodeKind; name: string };

export function targetsOf(graph: Graph, kinds: NodeKind[]): Target[] {
  return [...graph.nodes.values()]
    .filter((n) => kinds.includes(n.kind))
    .map(({ id, kind, name }) => ({ id, kind, name }));
}
