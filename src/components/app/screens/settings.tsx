import Link from "next/link";
import { format, type Dictionary } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { getSession } from "@/lib/backend";
import { formatAgo, formatDate } from "@/lib/dates";
import type { Demo } from "@/lib/demos";
import { getGraph } from "@/lib/graph";
import { countPeople } from "@/lib/people";
import { getScope } from "@/lib/scope";
import { getCosts, getMembers } from "@/lib/workspace";
import { RepoList } from "../repo-list";
import { WorkspaceSettingsForm } from "../setup-forms";
import { Avatar, PageHead } from "../ui";

type Text = Dictionary["app"]["settings"];
const TABS = ["repos", "members", "workspace"] as const;

function Tabs({ current, text }: { current: (typeof TABS)[number]; text: Text }) {
  return (
    <nav className="tabs" aria-label={text.title}>
      {TABS.map((tab) => (
        <Link key={tab} href={tab === "repos" ? "/app/settings" : `/app/settings/${tab}`} aria-current={tab === current ? "page" : undefined}>
          {text.tabs[tab]}
        </Link>
      ))}
    </nav>
  );
}

/** Repos, scans and the GitHub connection. Visitors of the demo only see the repos. */
export async function ReposSettings({ demo }: { demo: Demo | false }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph, costs] = await Promise.all([
    getText(),
    getLocale(),
    getGraph(scope),
    demo ? null : getCosts(scope.client, scope.workspaceId),
  ]);
  const t = app.settings;
  const { repos, maxRepos, github } = scope;
  const expired = Boolean(github?.expiresAt && new Date(github.expiresAt) < new Date());
  const full = repos.length >= maxRepos;
  const usd = (value: number, digits = 2) =>
    value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const linksOf = (id: string) =>
    [...graph.nodes.values()].filter((n) => n.repoId === id).reduce((sum, n) => sum + (graph.around.get(n.id)?.length ?? 0), 0);
  return (
    <>
      <PageHead title={t.title} lead={scope.name} />
      {!demo && (
        <>
          <Tabs current="repos" text={t} />
          <section className="card pad">
            <div className="split">
              <h2>{t.github}</h2>
              {github && (
                <p className="status">
                  <span className={`dot ${expired ? "danger" : "success"}`} />
                  {expired ? t.expired : t.working}
                </p>
              )}
            </div>
            <div className="split">
              <p className="muted">
                {github && (
                  <>
                    {app.repos.connectedAs} <span className="mono">{github.login}</span> · {t.readOnly}
                    {github.expiresAt && ` · ${app.repos.expires} ${formatDate(github.expiresAt, locale)}`}
                  </>
                )}
              </p>
              <Link href="/app/connect" className="btn">
                {github ? app.repos.changeToken : app.connect.submit}
              </Link>
            </div>
            <p className="hint">{t.next}</p>
          </section>
        </>
      )}
      <section className="stack">
        <div className="split">
          <h2>{format(t.count, { count: repos.length, max: maxRepos })}</h2>
          {!demo && !full && (
            <Link href="/app/add" className="btn primary">
              {app.repos.add}
            </Link>
          )}
        </div>
        <RepoList
          readOnly={demo !== false}
          text={app.repos}
          columns={{ branch: t.branch, links: t.links, cost: t.cost, actions: t.actions }}
          repos={repos.map((repo) => ({
            ...repo,
            scanned: formatAgo(repo.lastScanAt, locale, app.repos.never),
            links: linksOf(repo.id),
            cost: costs && format(t.dollars, { amount: usd(costs.byRepo.get(repo.id) ?? 0, 4) }),
          }))}
        />
        {costs && <p className="muted">{format(t.budget, { spent: usd(costs.spent), budget: usd(costs.budget) })}</p>}
        {!demo && full && (
          <p className="muted">
            {format(app.repos.limit, { max: maxRepos })}{" "}
            <a href={locale === "es" ? "/es#join" : "/#join"}>{app.repos.limitLink}</a>
          </p>
        )}
      </section>
    </>
  );
}

export async function MembersSettings() {
  const scope = await getScope(false);
  const [{ app }, locale, members, people, session] = await Promise.all([
    getText(),
    getLocale(),
    getMembers(scope.client, scope.workspaceId),
    countPeople(scope),
    getSession(),
  ]);
  const t = app.settings;
  // The database only has the id of each member: today there is one, whoever is signed in.
  const me = session?.user;
  const nameOf = (id: string) => (id === me?.id ? me.name || me.email || t.member : t.member);
  return (
    <>
      <PageHead title={t.title} lead={scope.name} />
      <Tabs current="members" text={t} />
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>{t.person}</th>
              <th>{t.role}</th>
              <th>{t.since}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.userId}>
                <td>
                  <span className="person-row">
                    <Avatar name={nameOf(m.userId)} />
                    <span>
                      {nameOf(m.userId)}
                      {m.userId === me?.id && <span className="hint">{t.you}</span>}
                    </span>
                  </span>
                </td>
                <td>{t.roles[m.role as keyof Text["roles"]] ?? m.role}</td>
                <td className="mono">{formatDate(m.since, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">{format(t.outside, { count: people })}</p>
      <p className="hint">{t.membersNext}</p>
    </>
  );
}

export async function WorkspaceSettings() {
  const scope = await getScope(false);
  const { app, common } = await getText();
  const t = app.settings;
  return (
    <>
      <PageHead title={t.title} lead={scope.name} />
      <Tabs current="workspace" text={t} />
      <WorkspaceSettingsForm text={app} generic={common.error} name={scope.name} locale={scope.answerLocale} />
    </>
  );
}
