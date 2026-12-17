import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { format, type Dictionary } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { exampleNodes } from "@/lib/ask";
import { getSession } from "@/lib/backend";
import type { Demo } from "@/lib/demos";
import { getGraph } from "@/lib/graph";
import { getInsights, type Insight } from "@/lib/insights";
import { countPeople } from "@/lib/people";
import { getScope, type Scope } from "@/lib/scope";
import { Icon, Khipu, PageHead } from "../ui";

type App = Dictionary["app"];

const DOT: Record<Insight["type"], string> = { direct: "warning", no_owner: "info", risk: "danger", hub: "", unsure: "info", failed: "danger" };

/** An insight as a title, a detail and a place to go. */
export function readInsight(insight: Insight, app: App, base: string) {
  const t = app.insights;
  const shared = { dot: DOT[insight.type], kind: t[insight.type].kind };
  switch (insight.type) {
    case "direct":
    case "no_owner":
    case "hub":
      return { ...shared, title: format(t[insight.type].title, insight), detail: insight.detail, href: `${base}/node/${insight.id}` };
    case "risk": {
      const detail = insight.person ? format(insight.gone ? t.risk.gone : t.risk.one, { person: insight.person }) : t.risk.unknown;
      return { ...shared, title: format(t.risk.title, insight), detail, href: `${base}/experts?node=${insight.id}` };
    }
    case "unsure":
      return { ...shared, title: format(t.unsure.title, insight), detail: t.unsure.detail, href: `${base}/map?view=links` };
    case "failed":
      return { ...shared, title: format(t.failed.title, insight), detail: t.failed.detail, href: `${base}/settings` };
  }
}

/** Before the first scan ends there is no graph: the khipu shows what is missing. */
function EmptyHome({ scope, app }: { scope: Scope; app: App }) {
  const t = app.home;
  const { repos, github } = scope;
  const scanning = repos.some((repo) => repo.status === "scanning");
  const [text, label, href] = scanning
    ? [t.emptyScan, app.banner.progress, "/app/scan"]
    : repos.length
      ? [t.emptyFailed, app.shell.settings, "/app/settings"]
      : github
        ? [t.emptyText, t.emptyPick, "/app/add"]
        : [t.emptyText, t.emptyConnect, "/app/connect"];
  return (
    <section className="card blank">
      <Khipu
        cords={repos.map((repo) => ({ name: repo.name, state: repo.status === "scanning" ? "busy" : "empty", knots: 0 }))}
        label={format(app.khipu.label, { count: repos.length })}
      />
      <h1>{scanning ? app.scan.title : t.emptyTitle}</h1>
      <p className="muted">{scope.demo ? app.demo.empty : text}</p>
      {!scope.demo && (
        <Link href={href} className="btn primary">
          {label}
        </Link>
      )}
    </section>
  );
}

export async function HomeScreen({ demo }: { demo: Demo | false }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  // A new account goes straight to the next step of the setup.
  if (!demo && !scope.github) redirect("/app/connect");
  if (graph.nodes.size === 0) return <EmptyHome scope={scope} app={app} />;

  const [people, insights, session] = await Promise.all([countPeople(scope), getInsights(scope), demo ? null : getSession()]);
  const { base, name } = scope;
  const t = app.home;
  const firstName = session?.user?.name?.split(" ")[0];
  const count = (kind: string) => [...graph.nodes.values()].filter((n) => n.kind === kind).length;
  const counts = [
    [t.counts.repos, scope.repos.length],
    [t.counts.services, count("service")],
    [t.counts.tables, count("table")],
    [t.counts.features, count("feature")],
    [t.counts.people, people],
  ] as const;
  const examples = exampleNodes(graph);
  const questions = [
    examples.table && format(app.ask.examples.impact, { name: examples.table.name }),
    examples.feature && format(app.ask.examples.explain, { name: examples.feature.name }),
    examples.service && format(app.ask.examples.experts, { name: examples.service.name }),
  ].filter((q) => q !== undefined);
  const cases = [
    { key: "impact", example: examples.table?.name, href: `${base}/impact` },
    { key: "features", example: examples.feature?.name, href: `${base}/features` },
    { key: "experts", example: examples.service?.name, href: `${base}/experts` },
    { key: "map", example: format(t.counts.services, { count: count("service") }), href: `${base}/map` },
  ] as const;

  return (
    <>
      <PageHead
        title={!demo && firstName ? format(t.hello, { name: firstName }) : name}
        lead={
          <>
            {demo && <>{app.demo.examples[demo].lead} </>}
            <span className="mono counts">{counts.map(([text, value]) => format(text, { count: value.toLocaleString(locale) })).join(" · ")}</span>
          </>
        }
      >
        <Link href={`${base}/map`} className="btn">
          {app.common.openMap}
        </Link>
      </PageHead>

      <section className="card ask-card">
        <Form action={`${base}/ask`} className="ask-line">
          <Icon name="ask" />
          <input name="q" type="search" aria-label={app.ask.label} placeholder={format(t.ask, { name })} maxLength={300} required autoComplete="off" />
          <button className="btn primary">{app.ask.submit}</button>
        </Form>
        <ul className="chips">
          {questions.map((question) => (
            <li key={question}>
              <Link className="chip question" href={`${base}/ask?q=${encodeURIComponent(question)}`}>
                {question}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <ul className="cases">
        {cases.map(({ key, example, href }) => (
          <li key={key}>
            <Link href={href} className="card case">
              <Icon name={key} />
              <span className="title">{t.cases[key].title}</span>
              <span className="muted">{t.cases[key].text}</span>
              {example && <span className="hint mono">{example}</span>}
            </Link>
          </li>
        ))}
      </ul>

      <section className="card list">
        <div className="split list-head">
          <h2>{t.insights}</h2>
          <p className="hint mono">{t.insightsHint}</p>
        </div>
        {insights.length === 0 && <p className="empty">{t.noInsights}</p>}
        <ul>
          {insights.map((insight) => {
            const { title, detail, kind, dot, href } = readInsight(insight, app, base);
            return (
              <li key={title}>
                <Link href={href} className="insight">
                  <span className={`dot ${dot}`} />
                  <span>
                    {title}
                    <span className="hint">{detail}</span>
                  </span>
                  <span className="hint mono kind">{kind}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      {demo && <p className="hint">{app.demo.examples[demo].credit}</p>}
    </>
  );
}
