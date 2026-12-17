import Link from "next/link";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { exampleNodes } from "@/lib/ask";
import { formatAgo, formatDate } from "@/lib/dates";
import type { Demo } from "@/lib/demos";
import { getGraph, isNodeId, targetsOf, type Graph, type GraphNode, type NodeKind } from "@/lib/graph";
import { getExperts, getKnowledgeRisk, plain, type Expert, type Risk, type RiskRow } from "@/lib/people";
import { getScope } from "@/lib/scope";
import { Avatar, first, hrefOf, Icon, NodeChips, PageHead, percent, shortList, type Query } from "../ui";

type Text = Dictionary["app"]["experts"];

const RISK_DOT: Record<Risk, string> = { high: "danger", medium: "warning", low: "success" };
const SCOPES: Record<keyof Text["scopes"], NodeKind[]> = {
  all: ["service", "repo", "table", "feature", "topic", "database", "external", "domain"],
  service: ["service", "repo"],
  table: ["table"],
  feature: ["feature", "domain"],
};

/** The node with that name, else the first one that contains it. */
function findNode(graph: Graph, kinds: NodeKind[], query: string): GraphNode | undefined {
  const wanted = plain(query);
  if (!wanted) return undefined;
  const nodes = kinds.flatMap((kind) => [...graph.nodes.values()].filter((n) => n.kind === kind));
  return nodes.find((n) => plain(n.name) === wanted) ?? nodes.find((n) => plain(n.name).includes(wanted));
}

function Ranking({ node, experts, people, text, locale, base }: { node: GraphNode; experts: Expert[]; people: number; text: Text; locale: Locale; base: string }) {
  if (experts.length === 0) {
    return (
      <div className="card pad">
        <h2 className="status">
          <span className="dot info" />
          {format(text.noPeopleTitle, { name: node.name })}
        </h2>
        <p className="muted">{text.noPeople}</p>
      </div>
    );
  }
  const top = experts[0].score || 1;
  const through = experts.some((e) => e.via.length > 1 || e.via[0] !== node.name);
  return (
    <section className="card list">
      <div className="split list-head">
        <h2 className="mono">
          <Link href={hrefOf(base, node)}>{node.name}</Link>
        </h2>
        <p className="hint">{format(text.resultHint, { count: people })}</p>
      </div>
      <ol>
        {experts.map((e, i) => (
          <li key={e.id}>
            <Link href={`${base}/node/${e.id}`} className="expert">
              <Avatar name={e.name} size="md" />
              <span className="who">
                {e.name}
                {through && <span className="hint mono">{format(text.through, { names: e.via.join(", ") })}</span>}
              </span>
              <span className="measure">
                <span className="bar-track" aria-hidden="true">
                  <span style={{ "--share": e.score / top } as React.CSSProperties} />
                </span>
                <StatLine expert={e} locale={locale} />
              </span>
              <ActivityNote expert={e} best={i === 0} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

async function StatLine({ expert, locale }: { expert: Expert; locale: Locale }) {
  const { app } = await getText();
  return (
    <span className="hint mono">
      {format(app.person.stats, expert)} · {formatAgo(expert.lastAt, locale)}
    </span>
  );
}

async function ActivityNote({ expert, best }: { expert: Expert; best: boolean }) {
  const { app } = await getText();
  return (
    <span className="hint status">
      <span className={`dot ${expert.active ? "success" : "warning"}`} />
      {expert.active ? (best ? app.experts.first : app.common.active) : app.common.inactive}
    </span>
  );
}

function RiskMap({ rows, text, locale, base }: { rows: RiskRow[]; text: Text; locale: Locale; base: string }) {
  const count = (risk: Risk) => rows.filter((r) => r.risk === risk).length;
  return (
    <section className="stack">
      <div>
        <h2>{text.riskTitle}</h2>
        <p className="muted">
          {text.riskLead}{" "}
          {rows.length > 0 && format(text.riskSummary, { high: count("high"), medium: count("medium"), total: rows.length })}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="muted">{text.riskNone}</p>
      ) : (
        <div className="card table">
          <table>
            <thead>
              <tr>
                <th>{text.part}</th>
                <th>{text.risk}</th>
                <th>
                  <abbr title={text.busFactorHint}>{text.busFactor}</abbr>
                </th>
                <th>{text.mainAuthor}</th>
                <th>{text.lastActivity}</th>
                <th>{text.people}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link className="mono" href={`${base}/experts?node=${r.id}`}>
                      {r.name}
                    </Link>
                    <span className="hint"> · {text.layers[r.layer as keyof Text["layers"]] ?? r.layer}</span>
                  </td>
                  <td>
                    <span className="status" title={text.reasons[r.risk]}>
                      <span className={`dot ${RISK_DOT[r.risk]}`} />
                      {text.risks[r.risk]}
                    </span>
                    <span className="sr-only">: {text.reasons[r.risk]}</span>
                  </td>
                  <td className="mono">{r.busFactor ?? "–"}</td>
                  <td>
                    {r.mainPersonId ? <Link href={`${base}/node/${r.mainPersonId}`}>{r.mainPerson}</Link> : "–"}
                    {r.mainPerson && !r.mainActive && <span className="hint"> · {text.gone}</span>}
                  </td>
                  <td className="mono">{formatDate(r.mainLastAt, locale, "–")}</td>
                  <td className="mono">{format(text.peopleOf, { active: r.activePeople, total: r.people })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export async function ExpertsScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph, risk] = await Promise.all([getText(), getLocale(), getGraph(scope), getKnowledgeRisk(scope)]);
  const t = app.experts;
  const { base } = scope;
  const keys = Object.keys(SCOPES) as (keyof typeof SCOPES)[];
  const kind = keys.find((k) => k === first(query.in)) ?? "all";
  const nodeId = first(query.node);
  const typed = first(query.q)?.trim().slice(0, 100);
  const node = isNodeId(nodeId) ? graph.nodes.get(nodeId) : typed ? findNode(graph, SCOPES[kind], typed) : undefined;
  const found = node ? await getExperts(scope, node.id) : null;
  const best = found?.experts[0];
  const examples = Object.values(exampleNodes(graph)).filter((n) => n !== undefined);
  const value = typed ?? node?.name ?? "";
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      {/* A plain GET form: works without JavaScript and the address can be shared. */}
      <form method="get" className="expert-search" role="search" key={`${value} ${kind}`}>
        <div className="big-search">
          <Icon name="search" />
          <input type="search" name="q" list="expert-names" defaultValue={value} placeholder={t.search} aria-label={t.searchLabel} required autoComplete="off" />
        </div>
        <datalist id="expert-names">
          {targetsOf(graph, SCOPES.all).map((n) => (
            <option key={n.id} value={n.name}>
              {app.kinds[n.kind]}
            </option>
          ))}
        </datalist>
        <fieldset className="segmented">
          <legend className="sr-only">{t.scopeLabel}</legend>
          {keys.map((k) => (
            <label key={k}>
              <input type="radio" name="in" value={k} defaultChecked={k === kind} />
              {t.scopes[k]}
            </label>
          ))}
        </fieldset>
        <button className="btn primary">{t.submit}</button>
      </form>

      <div className="with-aside">
        <div className="stack">
          {node && found && <Ranking node={node} {...found} text={t} locale={locale} base={base} />}
          {typed && !node && (
            <p className="card pad status">
              <span className="dot info" />
              {format(t.noMatch, { query: typed })}
            </p>
          )}
          {!node && !typed && (
            <section className="card pad">
              <h2 className="label">{t.tryTitle}</h2>
              <ul className="chips">
                {examples.map((n) => (
                  <li key={n.id}>
                    <Link href={`${base}/experts?node=${n.id}`} className="chip question">
                      {format(app.ask.examples.experts, { name: n.name })}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="stack">
          {best && (
            <section className="card pad">
              <h3>{format(t.whyTitle, { name: best.name })}</h3>
              <p className="muted">
                {format(t.why, {
                  share: percent(best.share, locale),
                  commits: best.commits,
                  reviews: best.reviews,
                  when: formatAgo(best.lastAt, locale),
                })}
              </p>
              {best.via.length > 1 && <p className="hint">{format(t.through, { names: shortList(best.via, 4, locale, app.impact.more) })}</p>}
            </section>
          )}
          <section className="card pad">
            <h3 className="label">{t.signalsTitle}</h3>
            <p className="muted">{t.signals}</p>
            {demo && <p className="hint">{app.person.privacyDemo}</p>}
          </section>
          {node && (
            <section className="card pad">
              <h3 className="label">{t.tryTitle}</h3>
              <NodeChips nodes={examples.filter((n) => n.id !== node.id)} base={base} />
            </section>
          )}
        </aside>
      </div>
      <RiskMap rows={risk} text={t} locale={locale} base={base} />
    </>
  );
}
