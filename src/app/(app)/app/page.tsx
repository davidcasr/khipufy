import Link from "next/link";
import { redirect } from "next/navigation";
import { GraphOverview } from "@/components/app/graph-overview";
import { Header } from "@/components/app/header";
import { RepoList } from "@/components/app/repo-list";
import { SignOut } from "@/components/app/setup";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { format } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { userClient } from "@/lib/backend";
import { formatDate } from "@/lib/dates";
import { getGraph, getWorkspace } from "@/lib/workspace";

export default async function Page() {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  if (!workspace.github) redirect("/app/connect");
  if (workspace.repos.length === 0) redirect("/app/add");
  const client = await userClient();
  if (!client) redirect("/sign-in");

  const [{ app }, locale, graph] = await Promise.all([
    getText(),
    getLocale(),
    getGraph(client, workspace.id),
  ]);
  const { github, repos, maxRepos } = workspace;
  const full = repos.length >= maxRepos;
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <main className="board">
        <WorkspaceNav base="/app" current="overview" text={app.nav} />
        <div className="split">
          <div>
            <h1>{workspace.name}</h1>
            <p className="muted">
              {app.repos.connectedAs} <span className="mono">{github.login}</span>
              {github.expiresAt && ` · ${app.repos.expires} ${formatDate(github.expiresAt, locale)}`}
              {" · "}
              <Link href="/app/connect">{app.repos.changeToken}</Link>
            </p>
          </div>
          {!full && (
            <Link href="/app/add" className="btn primary">
              {app.repos.add}
            </Link>
          )}
        </div>
        <GraphOverview graph={graph} text={app.graph} />
        <section className="stack">
          <h2>{app.repos.title}</h2>
          <RepoList
            text={app.repos}
            repos={repos.map((repo) => ({
              ...repo,
              scanned: formatDate(repo.lastScanAt, locale, app.repos.never),
            }))}
          />
          {full && (
            <p className="muted">
              {format(app.repos.limit, { max: maxRepos })}{" "}
              <a href={locale === "es" ? "/es#join" : "/#join"}>{app.repos.limitLink}</a>
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
