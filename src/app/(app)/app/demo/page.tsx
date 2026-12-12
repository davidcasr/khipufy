import type { Metadata } from "next";
import { GraphOverview } from "@/components/app/graph-overview";
import { Header } from "@/components/app/header";
import { RepoList } from "@/components/app/repo-list";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { getLocale, getText } from "@/i18n/request";
import { publicClient } from "@/lib/backend";
import { formatDate } from "@/lib/dates";
import { getGraph, getRepos } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.demo.metaTitle, description: app.demo.lead };
}

/** Open to anyone: the database lets signed-out visitors read the demo workspace and nothing else. */
export default async function Page() {
  const client = publicClient();
  const [{ app }, locale, { data: workspace }] = await Promise.all([
    getText(),
    getLocale(),
    client.from("workspaces").select("id").eq("is_demo", true).single(),
  ]);
  if (!workspace) throw new Error("The demo workspace is missing");
  const [graph, repos] = await Promise.all([
    getGraph(client, workspace.id),
    getRepos(client, workspace.id),
  ]);
  return (
    <div className="page">
      <Header>
        <a className="btn" href={locale === "es" ? "/es#join" : "/#join"}>
          {app.demo.signUp}
        </a>
      </Header>
      <main className="board">
        <div className="stack">
          <WorkspaceNav base="/app/demo" current="overview" text={app.nav} />
          <p className="label">{app.demo.badge}</p>
          <h1>{app.demo.title}</h1>
          <p className="lead">{app.demo.lead}</p>
        </div>
        {repos.length === 0 ? (
          <p className="muted">{app.demo.empty}</p>
        ) : (
          <>
            <GraphOverview graph={graph} text={app.graph} />
            <section className="stack">
              <h2>{app.repos.title}</h2>
              <RepoList
                readOnly
                text={app.repos}
                repos={repos.map((repo) => ({
                  ...repo,
                  scanned: formatDate(repo.lastScanAt, locale, app.repos.never),
                }))}
              />
            </section>
          </>
        )}
        <p className="hint">{app.demo.credit}</p>
      </main>
    </div>
  );
}
