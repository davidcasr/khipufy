import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { publicClient, userClient, type Client } from "./backend";
import { DEMOS, type Demo } from "./demos";
import { getRepos, getWorkspace, type Repo, type Workspace } from "./workspace";

/**
 * Where a screen reads from. The same screens serve the signed-in workspace (/app) and the
 * public demos (/app/demo, /app/demo-bank); row level security decides what each client can see.
 */
export type Scope = {
  client: Client;
  workspaceId: string;
  name: string;
  /** Which example this is, or false for a workspace with members. */
  demo: Demo | false;
  /** Prefix of every link of the workspace. */
  base: "/app" | `/app/${Demo}`;
  repos: Repo[];
  maxRepos: number;
  github: Workspace["github"];
  answerLocale: string;
};

/** The demos of this environment, for the switcher. */
export const getDemos = cache(async (): Promise<Demo[]> => {
  const { data } = await publicClient().from("workspaces").select("slug").eq("is_demo", true);
  return DEMOS.filter((demo) => data?.some((row) => row.slug === demo));
});

/** One object per request, so the queries below can be cached by it. */
export const getScope = cache(async (demo: Demo | false): Promise<Scope> => {
  if (demo) {
    const client = publicClient();
    const { data, error } = await client
      .from("workspaces")
      .select("id, name, max_repos, answer_locale")
      .eq("is_demo", true)
      .eq("slug", demo)
      .maybeSingle();
    if (error) throw new Error("The demo workspace could not be read");
    if (!data) notFound();
    return {
      client,
      workspaceId: data.id,
      name: data.name,
      demo,
      base: `/app/${demo}`,
      repos: await getRepos(client, data.id),
      maxRepos: data.max_repos,
      github: null,
      answerLocale: data.answer_locale,
    };
  }
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const client = await userClient();
  if (!client) redirect("/sign-in");
  return {
    client,
    workspaceId: workspace.id,
    name: workspace.name,
    demo,
    base: "/app",
    repos: workspace.repos,
    maxRepos: workspace.maxRepos,
    github: workspace.github,
    answerLocale: workspace.answerLocale,
  };
});

/**
 * Runs a read once per scope, and so once per request. React's cache() only works while a page
 * renders, and the chat reads the graph from a route.
 */
export function oncePerScope<T>(read: (scope: Scope) => Promise<T>): (scope: Scope) => Promise<T> {
  const answers = new WeakMap<Scope, Promise<T>>();
  return (scope) => {
    const known = answers.get(scope) ?? read(scope);
    answers.set(scope, known);
    return known;
  };
}
