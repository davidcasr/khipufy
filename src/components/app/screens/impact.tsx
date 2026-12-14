import Link from "next/link";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import type { Demo } from "@/lib/demos";
import { getGraph, isNodeId, targetsOf } from "@/lib/graph";
import { CHANGES, getImpact, type Change, type Hit, type Impact, type Severity } from "@/lib/impact";
import { buildPlan, planText, whyOf, type PlanStep } from "@/lib/plan";
import { getScope } from "@/lib/scope";
import { CopyButton } from "../copy-button";
import { CordDrawing, EvidenceList, first, hrefOf, NodeChips, PageHead, PersonRow, shortList, TargetSelect, type Query } from "../ui";

type App = Dictionary["app"];

export const SEVERITY_TONE: Record<Severity, "danger" | "warning" | "info"> = { breaks: "danger", likely: "warning", check: "info" };
const RISK_DOT: Record<Impact["risk"], string> = { high: "danger", medium: "warning", low: "info", none: "success" };
/** The drawing scrolls past this many cords; the list below has them all. */
const MAX_CORDS = 12;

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
function Plan({ steps, copy, app, base }: { steps: PlanStep[]; copy: string; app: App; base: string }) {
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
                {!person.active && ` · ${app.common.inactive}`}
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
  const stats = [
    [count("breaks"), t.breaks],
    [count("likely"), t.likely],
    [features.length, t.features],
    [contacts.length, t.people],
  ] as const;
  return (
    <>
      <section className="card summary">
        <h2 className="status">
          <span className={`dot ${RISK_DOT[risk]}`} />
          {t.risk[risk]}
        </h2>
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

      {systems.length > 0 && (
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
              <Plan steps={steps} copy={planText(impact, change, steps, app)} app={app} base={base} />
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

export async function ImpactScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  const t = app.impact;
  const nodeId = first(query.node);
  const change = CHANGES.find((c) => c === first(query.change)) ?? "rename";
  const targets = targetsOf(graph, ["table", "service", "topic", "repo", "database", "external"]);
  const selected = isNodeId(nodeId) && graph.nodes.has(nodeId) ? nodeId : undefined;
  const impact = selected ? await getImpact(scope, selected, change) : null;
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      {/* A plain GET form: works without JavaScript and the address can be shared. */}
      <form method="get" className="card change">
        <span className="muted">{t.before}</span>
        <span className="select">
          <select name="change" aria-label={t.changeLabel} defaultValue={change} key={change}>
            {CHANGES.map((c) => (
              <option key={c} value={c}>
                {t.changes[c]}
              </option>
            ))}
          </select>
        </span>
        <span className="select wide mono">
          <TargetSelect key={selected ?? ""} name="node" aria-label={t.node} targets={targets} groups={app.groups} defaultValue={selected ?? ""} required>
            <option value="" disabled hidden>
              {t.pick}
            </option>
          </TargetSelect>
        </span>
        <button className="btn primary">{t.submit}</button>
      </form>
      {impact ? (
        <Result impact={impact} change={change} app={app} locale={locale} base={scope.base} demo={demo} />
      ) : (
        <p className="muted">{t.hint}</p>
      )}
    </>
  );
}
