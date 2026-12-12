import "server-only";
import type { Client } from "./backend";

export type Text2 = { en?: string; es?: string };
export type MapKind = "service" | "repo" | "topic" | "table" | "database" | "external";
export type MapNode = {
  id: string;
  kind: MapKind;
  name: string;
  repo: string | null;
  summary: Text2;
};
export type Evidence = { path: string; line: number };
export type MapEdge = {
  id: string;
  src: string;
  dst: string;
  kind: string;
  confidence: number;
  method: string;
  /** reads and writes only: true when the service skips the table's owner, null when the owner is unknown. */
  direct: boolean | null;
  evidence: Evidence[];
};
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
export type EcosystemMap = { nodes: MapNode[]; edges: MapEdge[]; shared: SharedTable[] };

const SYSTEM_KINDS: MapKind[] = ["service", "repo", "topic", "table", "database", "external"];
const MAP_EDGES = ["calls", "publishes", "consumes", "reads", "writes", "owns", "uses", "contains"];
const EVIDENCE_PER_EDGE = 3;
/** Far above the demo (16 repos). A bigger company gets the first rows: the map is for MVP sizes. */
const MAX_ROWS = 5000;

function check<T>({ data, error }: { data: T; error: { code?: string } | null }): NonNullable<T> {
  if (error || data === null) throw new Error(`Database read failed: ${error?.code ?? "no data"}`);
  return data as NonNullable<T>;
}

export async function getDemoWorkspaceId(client: Client): Promise<string> {
  const { data } = await client.from("workspaces").select("id").eq("is_demo", true).single();
  if (!data) throw new Error("The demo workspace is missing");
  return data.id;
}

/** Repos, services, queues, tables, databases and externals, and how they connect (case 5). */
export async function getMap(client: Client, workspaceId: string): Promise<EcosystemMap> {
  const [nodes, edges, access, shared, repos, evidence] = await Promise.all([
    client
      .from("nodes")
      .select("id, kind, name, repo_id, summary")
      .eq("workspace_id", workspaceId)
      .in("kind", SYSTEM_KINDS)
      .order("name")
      .limit(MAX_ROWS),
    client
      .from("edges")
      .select("id, src_id, dst_id, kind, confidence, method")
      .eq("workspace_id", workspaceId)
      .in("kind", MAP_EDGES)
      .limit(MAX_ROWS),
    client
      .from("table_access")
      .select("table_id, service_id, access, is_direct")
      .eq("workspace_id", workspaceId)
      .limit(MAX_ROWS),
    client
      .from("shared_tables")
      .select("table_id, name, owner_repo, repos, writer_repos, direct_services, state")
      .eq("workspace_id", workspaceId),
    client.from("repos").select("id, full_name").eq("workspace_id", workspaceId),
    client
      .from("evidence")
      .select("edge_id, path, line_start")
      .eq("workspace_id", workspaceId)
      .not("edge_id", "is", null)
      .order("path")
      .limit(MAX_ROWS),
  ]);
  const repoNames = new Map<string, string>(check(repos).map((r) => [r.id, r.full_name]));
  const all = check(nodes);
  // A service speaks for its repo. Only repos without one (contracts, infrastructure) are drawn.
  const reposWithService = new Set(all.filter((n) => n.kind === "service").map((n) => n.repo_id));
  const drawn = all.filter((n) => n.kind !== "repo" || !reposWithService.has(n.repo_id));
  const ids = new Set(drawn.map((n) => n.id));

  const direct = new Map<string, boolean | null>(
    check(access).map((a) => [`${a.service_id} ${a.access} ${a.table_id}`, a.is_direct]),
  );
  const proofs = new Map<string, Evidence[]>();
  for (const row of check(evidence)) {
    const list = proofs.get(row.edge_id) ?? [];
    if (list.length < EVIDENCE_PER_EDGE) list.push({ path: row.path, line: row.line_start });
    proofs.set(row.edge_id, list);
  }
  const owners = new Map<string, string>();
  for (const n of all) if (n.kind === "service" || (n.kind === "repo" && !reposWithService.has(n.repo_id))) owners.set(n.repo_id, n.name);

  return {
    nodes: drawn.map((n) => ({
      id: n.id,
      kind: n.kind,
      name: n.name,
      repo: n.repo_id ? (repoNames.get(n.repo_id) ?? null) : null,
      summary: n.summary ?? {},
    })),
    edges: check(edges)
      .filter((e) => ids.has(e.src_id) && ids.has(e.dst_id))
      .map((e) => ({
        id: e.id,
        src: e.src_id,
        dst: e.dst_id,
        kind: e.kind,
        confidence: e.confidence,
        method: e.method,
        direct: direct.get(`${e.src_id} ${e.kind} ${e.dst_id}`) ?? null,
        evidence: proofs.get(e.id) ?? [],
      })),
    shared: check(shared)
      .map((t) => ({
        id: t.table_id,
        name: t.name,
        owner: t.owner_repo ? (owners.get(t.owner_repo) ?? null) : null,
        repos: t.repos,
        writerRepos: t.writer_repos,
        directServices: t.direct_services,
        state: t.state,
      }))
      // The ones written without the owner's API first: they break when the owner changes.
      .sort((a, b) => b.directServices - a.directServices || b.writerRepos - a.writerRepos || a.name.localeCompare(b.name)),
  };
}

export type Risk = "high" | "medium" | "low";
export type RiskRow = {
  id: string;
  kind: string;
  layer: string;
  name: string;
  busFactor: number | null;
  mainPerson: string | null;
  mainActive: boolean;
  people: number;
  lastActivity: string | null;
  risk: Risk;
};
export type Expert = {
  id: string;
  name: string;
  score: number;
  commits: number;
  reviews: number;
  lastAt: string;
  active: boolean;
  via: string[];
};
export type ExpertTarget = { id: string; kind: string; name: string };

const RISK_ORDER: Record<Risk, number> = { high: 0, medium: 1, low: 2 };

/** Who holds the knowledge of each service and feature (case 3). */
export async function getKnowledgeRisk(client: Client, workspaceId: string): Promise<RiskRow[]> {
  const rows = check(
    await client
      .from("knowledge_risk")
      .select("node_id, kind, layer, name, bus_factor, main_person_id, main_active, people, last_activity, risk")
      .eq("workspace_id", workspaceId)
      .limit(MAX_ROWS),
  );
  const personIds = [...new Set(rows.map((r) => r.main_person_id).filter(Boolean))];
  const people = personIds.length
    ? check(await client.from("nodes").select("id, name").in("id", personIds))
    : [];
  const names = new Map<string, string>(people.map((p) => [p.id, p.name]));
  return rows
    .map((r) => ({
      id: r.node_id,
      kind: r.kind,
      layer: r.layer,
      name: r.name,
      busFactor: r.bus_factor,
      mainPerson: names.get(r.main_person_id) ?? null,
      mainActive: Boolean(r.main_active),
      people: r.people,
      lastActivity: r.last_activity,
      risk: r.risk as Risk,
    }))
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || a.name.localeCompare(b.name));
}

/** Services, repos without a service, features and domains: what someone can ask an expert about. */
export async function getExpertTargets(client: Client, workspaceId: string): Promise<ExpertTarget[]> {
  const rows = check(
    await client
      .from("nodes")
      .select("id, kind, name, repo_id")
      .eq("workspace_id", workspaceId)
      .in("kind", ["service", "repo", "feature", "domain"])
      .order("name")
      .limit(MAX_ROWS),
  );
  const withService = new Set(rows.filter((n) => n.kind === "service").map((n) => n.repo_id));
  return rows
    .filter((n) => (n.kind === "service" ? n.repo_id : n.kind !== "repo" || !withService.has(n.repo_id)))
    .map((n) => ({ id: n.id, kind: n.kind, name: n.name }));
}

export async function getExperts(client: Client, nodeId: string): Promise<Expert[]> {
  const rows = check(await client.rpc("experts", { p_node_id: nodeId, p_limit: 8 }));
  return (rows as Array<Record<string, never>>).map((r) => ({
    id: r.person_id,
    name: r.name,
    score: r.score,
    commits: r.commits,
    reviews: r.reviews,
    lastAt: r.last_at,
    active: r.active,
    via: r.via ?? [],
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isNodeId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
