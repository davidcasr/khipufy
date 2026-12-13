import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userClient, type Client } from "./backend";

export type RepoStatus = "pending" | "scanning" | "ready" | "failed";
export type Repo = { id: string; name: string; branch: string; status: RepoStatus; lastScanAt: string | null };
export type Workspace = {
  id: string;
  name: string;
  maxRepos: number;
  answerLocale: string;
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
      .select("id, full_name, default_branch, status, last_scan_at")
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
    branch: repo.default_branch,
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
      .select("id, name, max_repos, answer_locale, github_connections(login, token_expires_at)")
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
    answerLocale: workspace.answer_locale,
    github: github ? { login: github.login, expiresAt: github.token_expires_at } : null,
    repos: await getRepos(client, workspace.id),
  };
});

export type Costs = { spent: number; budget: number; byRepo: Map<string, number> };

/** What the model cost this month. Members only: the demo does not show it. */
export async function getCosts(client: Client, workspaceId: string): Promise<Costs> {
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [budget, usage] = await Promise.all([
    client.from("workspace_budget").select("monthly_budget_usd, spent_usd").eq("workspace_id", workspaceId).single(),
    client
      .from("model_usage")
      .select("cost_usd, scans(repo_id)")
      .eq("workspace_id", workspaceId)
      .gte("created_at", month.toISOString()),
  ]);
  const byRepo = new Map<string, number>();
  for (const row of check(usage)) {
    const repo = [row.scans].flat()[0]?.repo_id;
    if (repo) byRepo.set(repo, (byRepo.get(repo) ?? 0) + Number(row.cost_usd));
  }
  const { monthly_budget_usd, spent_usd } = check(budget);
  return { spent: Number(spent_usd), budget: Number(monthly_budget_usd), byRepo };
}

export type Member = { userId: string; role: string; since: string };

export async function getMembers(client: Client, workspaceId: string): Promise<Member[]> {
  const rows = check(
    await client
      .from("workspace_members")
      .select("user_id, role, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at"),
  );
  return rows.map((m) => ({ userId: m.user_id, role: m.role, since: m.created_at }));
}
