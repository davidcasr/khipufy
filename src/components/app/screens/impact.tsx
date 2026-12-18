import Link from "next/link";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { formatDate } from "@/lib/dates";
import type { Demo } from "@/lib/demos";
import { getGraph, isNodeId, targetsOf, type Graph, type NodeKind, type Target } from "@/lib/graph";
import { CHANGES, getImpact, type Change, type Hit, type Impact, type Severity } from "@/lib/impact";
import { buildPlan, planText, whyOf, type PlanStep } from "@/lib/plan";
import { getScope } from "@/lib/scope";
import { CopyButton } from "../copy-button";
import { NodeSearch, type SearchOption } from "../node-search";
import { RecentImpacts, RememberImpact } from "../recent-impacts";
import { RISK_DOT } from "../risk";
import { CordDrawing, EvidenceList, first, hrefOf, NodeChips, PageHead, PersonRow, shortList, type Query } from "../ui";

type App = Dictionary["app"];

export const SEVERITY_TONE: Record<Severity, "danger" | "warning" | "info"> = { breaks: "danger", likely: "warning", check: "info" };
/** The drawing scrolls past this many cords; the list below has them all. */
const MAX_CORDS = 12;
/** What a change can start from: the system layer, not features or people. */
const KINDS: NodeKind[] = ["service", "table", "topic", "repo", "database", "external"];
const SUGGESTED = 5;
/** With fewer cords the list below says the same in less room. */
const MIN_DRAWN = 3;

/** Why the risk is what it is, in one sentence: who skips the owner, and who nobody active knows. */
function causeOf({ systems, contacts }: Impact, app: App, locale: Locale): string | null {
  const t = app.impact.cause;
  const names = (list: string[]) => shortList(list, 3, locale, app.impact.more);
  const direct = systems.filter((h) => h.severity === "breaks" && h.edge?.direct).map((h) => h.node.name);
  const gone = contacts.filter((c) => !c.person.active).map((c) => c.system);
  const parts = [
    direct.length > 0 && format(direct.length === 1 ? t.direct.one : t.direct.many, { names: names(direct) }),
    gone.length > 0 && format(t.gone, { names: names(gone) }),
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

const linksOf = (graph: Graph, id: string) => graph.around.get(id)?.length ?? 0;

/** The node a typed name means: the exact name, else the most connected one that contains it. */
function resolve(graph: Graph, targets: Target[], text: string | undefined) {
  const q = text?.trim().toLowerCase();
  if (!q) return undefined;
  const exact = targets.find((t) => t.name.toLowerCase() === q);
  if (exact) return exact.id;
  const hits = targets.filter((t) => t.name.toLowerCase().includes(q));
  return hits.sort((a, b) => linksOf(graph, b.id) - linksOf(graph, a.id))[0]?.id;
}

export function messageFor(impact: Impact, change: Change, app: App, locale: Locale) {
  const systems = impact.systems.filter((h) => h.severity !== "check").map((h) => h.node.name);
  const reached = systems.length ? systems : impact.systems.map((h) => h.node.name);
  return format(app.impact.message[change], { name: impact.node.name, systems: shortList(reached, 4, locale, app.impact.more) });
}

function HitCard({ hit, app, locale, base }: { hit: Hit; app: App; locale: Locale; base: string }) {
  const t = app.impact;
  return (
    <li className="card hit">
      <p className="hit-head">
        <span className={`dot ${SEVERITY_TONE[hit.severity]}`} />
        <Link href={hrefOf(base, hit.node)} className="mono">
          {hit.node.name}
        </Link>
        <span className={`chip tone-${SEVERITY_TONE[hit.severity]}`}>{t.severity[hit.severity]}</span>
        <span className="muted">
          {whyOf(hit, app, locale)}
          {hit.edge?.direct && ` · ${app.common.direct}`}
        </span>
        <span className="chip">
          {app.common.confidence} {hit.confidence.toFixed(2)}
        </span>
      </p>
      {hit.evidence.length > 0 ? <EvidenceList list={hit.evidence} /> : <p className="hint">{t.noEvidence}</p>}
    </li>
  );
}

/** The same steps the copied checklist has, with the person to tell and the lines to change. */
function Plan({ steps, copy, app, base, locale }: { steps: PlanStep[]; copy: string; app: App; base: string; locale: Locale }) {
  const t = app.impact.plan;
  return (
    <section className="card list">
      <div className="split list-head">
        <div>
          <h2>{t.title}</h2>
          <p className="hint">{t.hint}</p>
        </div>
        <CopyButton value={copy} text={t} />
      </div>
      <ol className="plan">
        {steps.map(({ text, person, evidence }) => (
          <li key={text}>
            <p>{text}</p>
            {person && (
              <p className="hint">
                {t.talk} <Link href={`${base}/node/${person.id}`}>{person.name}</Link>
                {!person.active && ` · ${format(app.common.since, { date: formatDate(person.lastAt, locale) })}`}
              </p>
            )}
            {evidence.length > 0 && <EvidenceList list={evidence} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Result({ impact, change, app, locale, base, demo }: { impact: Impact; change: Change; app: App; locale: Locale; base: string; demo: Demo | false }) {
  const t = app.impact;
  const { node, systems, data, features, contacts, unsure, risk } = impact;
  const count = (severity: Severity) => systems.filter((h) => h.severity === severity).length;
  const steps = buildPlan(impact, change, app, locale);
  // Breaks always shows; a zero anywhere else says nothing.
  const stats = (
    [
      [count("breaks"), t.breaks],
      [count("likely"), t.likely],
      [features.length, t.features],
      [contacts.length, t.people],
    ] as const
  ).filter(([value], i) => i === 0 || value > 0);
  const cause = causeOf(impact, app, locale);
  return (
    <>
      <section className="card summary">
        <h2 className="status">
          <span className={`dot ${RISK_DOT[risk]}`} />
          {t.risk[risk]}
        </h2>
        {cause && <p className="cause">{cause}</p>}
        {stats.map(([value, label]) => (
          <p key={label} className="muted">
            <b className="mono">{value}</b> {label}
          </p>
        ))}
        {unsure > 0 && (
          <p className="hint status">
            <span className="dot info" />
            {unsure} {t.unsure}
          </p>
        )}
      </section>

      {systems.length >= MIN_DRAWN && (
        <CordDrawing
          name={node.name}
          label={format(t.drawing, { name: node.name })}
          tone={SEVERITY_TONE[systems[0].severity]}
          cords={systems.slice(0, MAX_CORDS).map((h) => ({
            id: h.node.id,
            name: h.node.name,
            href: hrefOf(base, h.node),
            tone: SEVERITY_TONE[h.severity],
            confidence: h.confidence,
            note: `${h.depth > 1 && h.from ? format(t.through, { name: h.from.name }) : t.severity[h.severity]} · ${h.confidence.toFixed(2)}`,
          }))}
        />
      )}

      <div className="with-aside">
        <section className="stack">
          {systems.length > 0 ? (
            <>
              <Plan steps={steps} copy={planText(impact, change, steps, app)} app={app} base={base} locale={locale} />
              <h2>{t.systemsTitle}</h2>
              <ul className="stack">
                {systems.map((hit) => (
                  <HitCard key={hit.node.id} hit={hit} app={app} locale={locale} base={base} />
                ))}
              </ul>
            </>
          ) : (
            <p className="card pad muted">{format(t.noneText, { name: node.name })}</p>
          )}
        </section>
        <aside className="stack">
          {features.length > 0 && (
            <section className="card pad">
              <h3 className="label">{t.featuresTitle}</h3>
              <NodeChips nodes={features.map((h) => h.node)} base={base} />
            </section>
          )}
          {data.length > 0 && (
            <section className="card pad">
              <h3 className="label">{t.dataTitle}</h3>
              <NodeChips nodes={data.map((h) => h.node)} base={base} />
            </section>
          )}
          {contacts.length > 0 && (
            <section className="card pad">
              <h3 className="label">{t.tell}</h3>
              <div className="rows">
                {contacts.map(({ person, system }) => (
                  <PersonRow key={person.id} person={person} base={base} note={system} />
                ))}
              </div>
              {demo && <p className="hint">{app.person.privacyDemo}</p>}
              <p className="quote">{messageFor(impact, change, app, locale)}</p>
              <CopyButton value={messageFor(impact, change, app, locale)} text={t} />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

/** Before the first analysis: where to start, from the graph and from this browser. */
function Suggestions({ graph, targets, change, app, locale, base }: { graph: Graph; targets: Target[]; change: Change; app: App; locale: Locale; base: string }) {
  const t = app.impact;
  const top = [...targets].sort((a, b) => linksOf(graph, b.id) - linksOf(graph, a.id)).slice(0, SUGGESTED);
  return (
    <>
      <p className="muted">{t.hint}</p>
      <div className="suggestions">
        {top.length > 0 && (
          <section className="card pad suggest">
            <h2 className="label">{t.suggest.connected}</h2>
            <ul>
              {top.map((n) => (
                <li key={n.id}>
                  <Link href={`${base}/impact?node=${n.id}&change=${change}`}>
                    <span className="mono">{n.name}</span>
                    <span className="hint">{app.kinds[n.kind]}</span>
                    <span className="mono hint">{format(t.search.links, { count: linksOf(graph, n.id) })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <RecentImpacts base={base} locale={locale} text={{ title: t.suggest.recent, changes: t.changeOptions, risk: t.risk }} />
      </div>
    </>
  );
}

export async function ImpactScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  const t = app.impact;
  const nodeId = first(query.node);
  const typed = first(query.q);
  const change = CHANGES.find((c) => c === first(query.change)) ?? "rename";
  const targets = targetsOf(graph, KINDS);
  const picked = isNodeId(nodeId) && graph.nodes.has(nodeId) ? nodeId : undefined;
  // Without JavaScript only the typed text arrives: find the node it names.
  const selected = picked ?? resolve(graph, targets, typed);
  const impact = selected ? await getImpact(scope, selected, change) : null;
  const options: SearchOption[] = KINDS.flatMap((kind) =>
    targets
      .filter((n) => n.kind === kind)
      .map((n) => ({ id: n.id, name: n.name, kind, group: app.groups[kind], repo: graph.nodes.get(n.id)?.repo ?? null, links: linksOf(graph, n.id) })),
  );
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      {/* A plain GET form: the address can be shared, and it works without JavaScript. */}
      <form method="get" action={`${scope.base}/impact`} className="card change">
        <NodeSearch
          key={selected ?? typed ?? ""}
          options={options}
          selected={selected}
          query={typed}
          text={{ ...t.search, label: t.node }}
        />
        <div className="change-row">
          <fieldset className="segmented" key={change}>
            <legend className="sr-only">{t.changeLabel}</legend>
            {CHANGES.map((c) => (
              <label key={c}>
                <input type="radio" name="change" value={c} defaultChecked={c === change} />
                {t.changeOptions[c]}
              </label>
            ))}
          </fieldset>
          <button className="btn primary">{t.submit}</button>
        </div>
      </form>
      {impact ? (
        <>
          <RememberImpact base={scope.base} entry={{ node: impact.node.id, name: impact.node.name, change, risk: impact.risk }} />
          <Result impact={impact} change={change} app={app} locale={locale} base={scope.base} demo={demo} />
        </>
      ) : typed ? (
        <p className="muted">{format(t.search.notFound, { q: typed })}</p>
      ) : (
        <Suggestions graph={graph} targets={targets} change={change} app={app} locale={locale} base={scope.base} />
      )}
    </>
  );
}
