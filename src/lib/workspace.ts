import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userClient, type Client } from "./backend";

export type RepoStatus = "pending" | "scanning" | "ready" | "failed";
export type Repo = { id: string; name: string; status: RepoStatus; lastScanAt: string | null };
export type Workspace = {
  id: string;
  name: string;
  maxRepos: number;
  github: { login: string; expiresAt: string | null } | null;
  repos: Repo[];
};

/** A scan runs for 15 minutes at most: one that is still open after this died without saying so. */
const SCAN_TIMEOUT_MS = 20 * 60 * 1000;

function check<T>({ data, error }: { data: T; error: { code?: string } | null }): NonNullable<T> {
  if (error || data === null) throw new Error(`Database read failed: ${error?.code ?? "no data"}`);
  return data as NonNullable<T>;
}

export async function getRepos(client: Client, workspaceId: string): Promise<Repo[]> {
  const [repos, scans] = await Promise.all([
    client
      .from("repos")
      .select("id, full_name, status, last_scan_at")
      .eq("workspace_id", workspaceId)
      .order("full_name"),
    client
      .from("scans")
      .select("repo_id")
      .eq("workspace_id", workspaceId)
      .in("status", ["queued", "running"])
      .gt("created_at", new Date(Date.now() - SCAN_TIMEOUT_MS).toISOString()),
  ]);
  const open = new Set(check(scans).map((scan) => scan.repo_id));
  return check(repos).map((repo) => ({
    id: repo.id,
    name: repo.full_name,
    status: repo.status === "scanning" && !open.has(repo.id) ? "failed" : repo.status,
    lastScanAt: repo.last_scan_at,
  }));
}

/** The signed-in user's workspace, or null when they have not created it yet. */
export const getWorkspace = cache(async (): Promise<Workspace | null> => {
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const [workspace] = check(
    await client
      .from("workspaces")
      .select("id, name, max_repos, github_connections(login, token_expires_at)")
      .eq("is_demo", false)
      .limit(1),
  );
  if (!workspace) return null;
  // One row per workspace: the API answers with an object, or with a list of one.
  const github = [workspace.github_connections].flat()[0];
  return {
    id: workspace.id,
    name: workspace.name,
    maxRepos: workspace.max_repos,
    github: github ? { login: github.login, expiresAt: github.token_expires_at } : null,
    repos: await getRepos(client, workspace.id),
  };
});

export type Access = { service: string; direct: boolean };
export type TableRow = { name: string; owner: string | null; reads: Access[]; writes: Access[] };
export type Graph = {
  counts: Record<"service" | "table" | "topic" | "external" | "person", number>;
  tables: TableRow[];
};

export async function getGraph(client: Client, workspaceId: string): Promise<Graph> {
  const count = async (kind: string) => {
    const { count, error } = await client
      .from("nodes")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("kind", kind);
    if (error) throw new Error(`Database read failed: ${error.code}`);
    return count ?? 0;
  };
  const [nodes, access, service, table, topic, external, person] = await Promise.all([
    client
      .from("nodes")
      .select("id, kind, name, repo_id")
      .eq("workspace_id", workspaceId)
      .in("kind", ["repo", "service", "table"])
      .order("name"),
    client
      .from("table_access")
      .select("table_id, service_id, access, owner_repo, is_direct")
      .eq("workspace_id", workspaceId),
    count("service"),
    count("table"),
    count("topic"),
    count("external"),
    count("person"),
  ]);
  const all = check(nodes);
  const names = new Map<string, string>(all.map((node) => [node.id, node.name]));
  // The service speaks for its repo. A repo without one, such as infrastructure, speaks for itself.
  const owners = new Map<string, string>(
    ["repo", "service"].flatMap((kind) =>
      all.filter((node) => node.kind === kind).map((node) => [node.repo_id, node.name] as const),
    ),
  );
  const rows = new Map<string, TableRow>();
  for (const edge of check(access)) {
    const name = names.get(edge.table_id);
    const service = names.get(edge.service_id);
    if (!name || !service) continue;
    const row = rows.get(name) ?? { name, owner: owners.get(edge.owner_repo) ?? null, reads: [], writes: [] };
    row[edge.access === "writes" ? "writes" : "reads"].push({ service, direct: edge.is_direct === true });
    rows.set(name, row);
  }
  const users = (row: TableRow) => new Set([...row.reads, ...row.writes].map((a) => a.service)).size;
  return {
    counts: { service, table, topic, external, person },
    // The most shared tables first: they are the risky ones to change.
    tables: [...rows.values()].sort((a, b) => users(b) - users(a) || a.name.localeCompare(b.name)),
  };
}
