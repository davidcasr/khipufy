import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Setup } from "@/components/app/setup";
import { AutoRefresh } from "@/components/app/shell-client";
import { format } from "@/i18n";
import { getText } from "@/i18n/request";
import { getGraph } from "@/lib/graph";
import { countPeople } from "@/lib/people";
import { getScope } from "@/lib/scope";
import type { RepoStatus } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.scan.metaTitle };
}

const DOT: Record<RepoStatus, string> = { pending: "", scanning: "busy", ready: "success", failed: "danger" };

/** Progress of the scans. The scanner reports when each repo starts and ends, not how far it is. */
export default async function Page() {
  const scope = await getScope(false);
  const { repos } = scope;
  if (repos.length === 0) redirect("/app/add");
  const [{ app }, graph, people] = await Promise.all([getText(), getGraph(scope), countPeople(scope)]);
  const t = app.scan;
  const busy = repos.some((repo) => repo.status === "scanning");
  const done = repos.filter((repo) => repo.status !== "scanning").length;
  const ready = repos.some((repo) => repo.status === "ready");
  const count = (kind: string) => [...graph.nodes.values()].filter((n) => n.kind === kind).length;
  const found = [
    [app.groups.service, count("service")],
    [app.groups.table, count("table")],
    [app.groups.external, count("external")],
    [app.groups.person, people],
  ];
  return (
    <Setup step={busy ? 3 : 4}>
      <div>
        <h1>{busy || !ready ? t.title : t.doneTitle}</h1>
        <p className="lead">{t.lead}</p>
      </div>
      <div className="stack">
        <p className="mono" role="status">
          {format(t.progress, { done, total: repos.length })}
        </p>
        <progress value={done} max={repos.length} aria-label={app.steps[3]} />
      </div>
      <dl className="stats">
        {found.map(([label, value]) => (
          <div key={label} className="card">
            <dt className="label">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="card list scan-rows">
        {repos.map((repo) => (
          <li key={repo.id} className="split">
            <span className="mono">{repo.name}</span>
            <span className="status hint">
              <span className={`dot ${DOT[repo.status]}`} />
              {app.repos.status[repo.status]}
            </span>
          </li>
        ))}
      </ul>
      <div className="split">
        <p className="hint">{busy && t.leave}</p>
        <Link href={ready ? "/app/insight" : "/app/settings"} className="btn primary">
          {ready ? t.results : app.shell.settings}
        </Link>
      </div>
      {busy && <AutoRefresh />}
    </Setup>
  );
}
