import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { getSession } from "@/lib/backend";
import { getGraph, type NodeKind } from "@/lib/graph";
import { formatAgo, formatDate } from "@/lib/dates";
import type { Demo } from "@/lib/demos";
import { getDemos, getScope, type Scope } from "@/lib/scope";
import { LanguageForm } from "./header";
import { SECTIONS, SIDEBAR_ID } from "./sections";
import { AutoRefresh, Crumb, JumpTo, SideLink } from "./shell-client";
import { ThemeButton } from "./theme-button";
import { Avatar, Icon, shortList } from "./ui";

type App = Dictionary["app"];

function GraphStatus({ scope, app, locale }: { scope: Scope; app: App; locale: Locale }) {
  const has = (status: string) => scope.repos.some((repo) => repo.status === status);
  const last = scope.repos.map((r) => r.lastScanAt).filter((date) => date !== null).sort().at(-1) ?? null;
  const [dot, label] = has("scanning")
    ? ["busy", app.shell.scanning]
    : has("failed")
      ? ["danger", app.shell.failed]
      : last
        ? ["success", app.shell.upToDate]
        : ["", app.shell.notScanned];
  return (
    <div className="card side-status">
      <p className="status">
        <span className={`dot ${dot}`} />
        {label}
      </p>
      <p className="hint mono">
        {format(app.shell.repos, { count: scope.repos.length })}
        {last && ` · ${format(app.shell.scanned, { when: formatAgo(last, locale) })}`}
      </p>
    </div>
  );
}

const WARN_DAYS = 7;
/** What the top bar can go to. People are found from the pages of what they know. */
const JUMP_KINDS: NodeKind[] = ["service", "table", "topic", "feature", "repo", "database", "external"];

function Banners({ scope, app, locale }: { scope: Scope; app: App; locale: Locale }) {
  const scanning = scope.repos.filter((repo) => repo.status === "scanning").map((repo) => repo.name.split("/").at(-1)!);
  const expiresAt = scope.github?.expiresAt ?? null;
  const daysLeft = expiresAt ? (new Date(expiresAt).getTime() - new Date().getTime()) / 86_400_000 : Infinity;
  return (
    <>
      {scanning.length > 0 && (
        <p className="banner" role="status">
          <span className="dot busy" />
          <span>{format(app.banner.scanning, { repos: shortList(scanning, 3, locale, app.impact.more) })}</span>
          {!scope.demo && <Link href="/app/scan">{app.banner.progress}</Link>}
        </p>
      )}
      {daysLeft < WARN_DAYS && (
        <p className="banner" role="status">
          <span className={`dot ${daysLeft <= 0 ? "danger" : "warning"}`} />
          <span>{daysLeft <= 0 ? app.banner.expired : format(app.banner.expiring, { date: formatDate(expiresAt, locale) })}</span>
          <Link href="/app/connect">{app.banner.replace}</Link>
        </p>
      )}
    </>
  );
}

/** Frame of every workspace screen: sections on the left, search and preferences on top. */
export async function Shell({ demo, children }: { demo: Demo | false; children: React.ReactNode }) {
  const [scope, demos, { app, common }, locale] = await Promise.all([getScope(demo), getDemos(), getText(), getLocale()]);
  const graph = await getGraph(scope);
  const jumpOptions = JUMP_KINDS.flatMap((kind) =>
    [...graph.nodes.values()]
      .filter((n) => n.kind === kind)
      .map((n) => ({ id: n.id, name: n.name, kind, group: app.groups[kind], repo: n.repo, links: graph.around.get(n.id)?.length ?? 0 })),
  );
  const user = demo ? null : (await getSession())?.user;
  const { base, name } = scope;
  const t = app.shell;
  const home = locale === "es" ? "/es" : "/";
  return (
    <div className="shell">
      <a className="skip" href="#content">
        {common.skip}
      </a>
      <nav id={SIDEBAR_ID} className="sidebar" popover="auto" aria-label={t.label}>
        <div className="split">
          {/* The landing is a separate document, so this is a full page load. */}
          <a className="brand" href={home}>
            <Logo size={28} />
            <span>{common.brand}</span>
          </a>
          <button type="button" className="btn icon close" popoverTarget={SIDEBAR_ID} popoverTargetAction="hide" aria-label={t.close}>
            <Icon name="close" />
          </button>
        </div>
        <details className="switcher">
          <summary aria-label={`${t.switch}: ${name}`}>
            <span className="square" aria-hidden="true">
              {name[0]?.toLowerCase()}
            </span>
            <span className="name">{name}</span>
            <Icon name="switch" />
          </summary>
          {demo && <Link href="/app">{t.yours}</Link>}
          {demos.filter((other) => other !== demo).map((other) => (
            <Link key={other} href={`/app/${other}`}>
              {format(t.demo, { name: app.demo.examples[other].name })}
            </Link>
          ))}
        </details>
        {SECTIONS.map((section) => (
          <SideLink key={section} base={base} section={section} text={t} />
        ))}
        <div className="side-end">
          <GraphStatus scope={scope} app={app} locale={locale} />
          <SideLink base={base} section="settings" text={t} />
          {demo ? (
            <a className="btn" href={`${home}#join`}>
              {app.demo.signUp}
            </a>
          ) : (
            <div className="user">
              <Avatar name={user?.name || user?.email || "?"} />
              <span className="name">{user?.name || user?.email}</span>
              <form action={signOut}>
                <button className="btn icon" aria-label={app.signOut} title={app.signOut}>
                  <Icon name="signOut" />
                </button>
              </form>
            </div>
          )}
        </div>
      </nav>
      <div className="shell-main">
        <header className="topbar">
          <button type="button" className="btn icon menu" popoverTarget={SIDEBAR_ID} aria-label={t.menu}>
            <Icon name="menu" />
          </button>
          <p className="crumbs mono">
            <span className="name">{name.toLowerCase()}</span>
            <span aria-hidden="true">/</span>
            <Crumb base={base} text={t} />
          </p>
          <JumpTo base={base} options={jumpOptions} text={{ ...app.impact.search, label: t.searchLabel, placeholder: t.search }} />
          {demo && <span className="badge mono">{t.demoBadge}</span>}
          <LanguageForm />
          <ThemeButton />
        </header>
        <Banners scope={scope} app={app} locale={locale} />
        <main id="content" className="screen">
          {children}
        </main>
      </div>
      {scope.repos.some((repo) => repo.status === "scanning") && <AutoRefresh />}
    </div>
  );
}
