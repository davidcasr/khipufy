"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale, type Dictionary } from "@/i18n";
import { userClient } from "@/lib/backend";
import { callScanApi } from "@/lib/scan-api";
import { getWorkspace } from "@/lib/workspace";

type App = Dictionary["app"];
export type WorkspaceState = { error?: "name" | "generic"; saved?: boolean };
export type ConnectState = { error?: keyof App["connect"]["errors"] | "generic" };
export type ReposState = { error?: keyof App["repos"]["errors"] };

const CONNECT_ERRORS = ["token_format", "token_invalid", "token_no_repos", "github_unavailable"] as const;
const SCAN_ERRORS = [
  "repo_limit_reached",
  "scan_limit_reached",
  "budget_reached",
  "not_connected",
  "token_invalid",
  "github_unavailable",
] as const;

function known<T extends string>(codes: readonly T[], code: string): T | undefined {
  return codes.find((candidate) => code.includes(candidate));
}

/** "Café del Sur, S.A." becomes "cafe-del-sur-s-a". */
function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 32)
    .replace(/^-+|-+$/g, "");
}

export async function createWorkspace(_: WorkspaceState, form: FormData): Promise<WorkspaceState> {
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const name = String(form.get("name") ?? "").trim();
  const locale = form.get("locale");
  const slug = slugify(name);
  if (name.length < 2 || name.length > 80 || slug.length < 2) return { error: "name" };

  // Two companies can share a name, so the address always carries a suffix.
  const { error } = await client.rpc("create_workspace", {
    p_name: name,
    p_slug: `${slug}-${crypto.randomUUID().slice(0, 4)}`,
    p_locale: isLocale(locale) ? locale : "en",
  });
  if (error && !error.message.includes("workspace_limit_reached")) {
    console.error("create_workspace_failed", error.code);
    return { error: "generic" };
  }
  redirect("/app/connect");
}

export async function updateWorkspace(_: WorkspaceState, form: FormData): Promise<WorkspaceState> {
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const name = String(form.get("name") ?? "").trim();
  const locale = form.get("locale");
  if (name.length < 2 || name.length > 80 || slugify(name).length < 2) return { error: "name" };
  // Row level security only lets an owner change it: for anyone else no row comes back.
  const { data, error } = await client
    .from("workspaces")
    .update({ name, answer_locale: isLocale(locale) ? locale : "en" })
    .eq("id", workspace.id)
    .select("id");
  if (error || data?.length !== 1) return { error: "generic" };
  revalidatePath("/app", "layout");
  return { saved: true };
}

export async function connectGithub(_: ConnectState, form: FormData): Promise<ConnectState> {
  const token = String(form.get("token") ?? "").trim();
  if (!/^github_pat_[A-Za-z0-9_]{20,255}$/.test(token)) return { error: "token_format" };
  const { error } = await callScanApi("connect", { token });
  if (error) return { error: known(CONNECT_ERRORS, error) ?? "generic" };
  const workspace = await getWorkspace();
  redirect(workspace?.repos.length ? "/app/settings" : "/app/add");
}

async function startScans(repoIds: string[]): Promise<ReposState> {
  const { data, error } = await callScanApi("scan", { repoIds });
  const code = error ?? data?.failed[0]?.error;
  return code ? { error: known(SCAN_ERRORS, code) ?? "scan_failed" } : {};
}

export async function addRepos(_: ReposState, form: FormData): Promise<ReposState> {
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const names = form.getAll("repo").map(String);
  if (names.length === 0) return { error: "none_selected" };

  // The default branch comes from GitHub, not from the form.
  const { data, error } = await callScanApi("repos");
  if (error !== null) return { error: known(SCAN_ERRORS, error) ?? "scan_failed" };
  const chosen = data.repos.filter((repo) => names.includes(repo.fullName));
  if (chosen.length === 0) return { error: "none_selected" };
  const added = await client
    .from("repos")
    .insert(
      chosen.map((repo) => ({
        workspace_id: workspace.id,
        full_name: repo.fullName,
        default_branch: repo.defaultBranch,
      })),
    )
    .select("id");
  if (added.error) return { error: known(SCAN_ERRORS, added.error.message) ?? "scan_failed" };
  // If a scan does not start, its repo is already listed with a button to try again.
  await startScans(added.data.map((repo: { id: string }) => repo.id));
  redirect("/app/scan");
}

export async function rescanRepo(_: ReposState, form: FormData): Promise<ReposState> {
  const result = await startScans([String(form.get("id"))]);
  revalidatePath("/app", "layout");
  return result;
}

export async function removeRepo(_: ReposState, form: FormData): Promise<ReposState> {
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const { error } = await client.from("repos").delete().eq("id", String(form.get("id")));
  revalidatePath("/app", "layout");
  return error ? { error: "remove_failed" } : {};
}
