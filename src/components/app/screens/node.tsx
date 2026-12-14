import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { formatAgo } from "@/lib/dates";
import type { Demo } from "@/lib/demos";
import { getGraph, isNodeId, type GraphNode, type TableState } from "@/lib/graph";
import { getNodeView, type NodeView, type Relation } from "@/lib/node";
import { getPerson } from "@/lib/people";
import { getScope, type Scope } from "@/lib/scope";
import { Avatar, EvidenceList, Experts, hrefOf, LineSample, NodeChips, percent, relationText, summaryOf } from "../ui";

type App = Dictionary["app"];
type Props = { scope: Scope; app: App; locale: Locale };

const STATE_DOT: Record<TableState, string> = { direct: "warning", no_owner: "info", shared: "" };

function Connections({ relations, app, base }: { relations: Relation[]; app: App; base: string }) {
  const t = app.node;
  if (relations.length === 0) return <p className="card pad muted">{t.noConnections}</p>;
  return (
    <div className="card table">
      <table>
        <thead>
          <tr>
            <th>{t.direction}</th>
            <th>{t.how}</th>
            <th>{t.with}</th>
            <th>{t.evidence}</th>
            <th>{app.common.confidence}</th>
          </tr>
        </thead>
        <tbody>
          {relations.map(({ edge, other, outgoing, evidence }) => (
            <tr key={edge.id}>
              <td className="mono muted">{outgoing ? t.outgoing : t.incoming}</td>
              <td>
                {relationText(app, edge.kind, outgoing)}
                {edge.direct && (
                  <span className="hint status">
                    <span className="dot warning" />
                    {app.common.direct}
                  </span>
                )}
              </td>
              <td>
                <Link href={hrefOf(base, other)} className="mono">
                  {other.name}
                </Link>
                <span className="hint"> · {app.kinds[other.kind].toLowerCase()}</span>
              </td>
              <td>{evidence.length ? <EvidenceList list={evidence} /> : <span className="muted">–</span>}</td>
              <td>
                <span className="status mono">
                  <LineSample confidence={edge.confidence} direct={edge.direct === true} />
                  {edge.confidence.toFixed(2)}
                </span>
                {edge.method === "llm" && <span className="hint">{app.common.byModel}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Who reads and writes a table: W and R per service, amber when it skips the owner. */
function AccessMatrix({ relations, app, base }: { relations: Relation[]; app: App; base: string }) {
  const t = app.node;
  const services = new Map<string, { node: GraphNode; writes?: Relation; reads?: Relation }>();
  for (const r of relations) {
    if (r.edge.kind !== "reads" && r.edge.kind !== "writes") continue;
    const row = services.get(r.other.id) ?? { node: r.other };
    row[r.edge.kind] = r;
    services.set(r.other.id, row);
  }
  if (services.size === 0) return null;
  const cell = (letter: string, relation?: Relation) => {
    if (!relation) {
      return (
        <td className="muted">
          <span aria-hidden="true">·</span>
          <span className="sr-only">{t.no}</span>
        </td>
      );
    }
    const unsure = relation.edge.confidence < 0.6;
    return (
      <td>
        <span className={`access ${unsure ? "unsure" : relation.edge.direct ? "direct" : ""}`} aria-hidden="true">
          {unsure ? "?" : letter}
        </span>
        <span className="sr-only">{unsure ? t.unsure : relation.edge.direct ? `${t.yes}, ${app.common.direct}` : t.yes}</span>
      </td>
    );
  };
  return (
    <section className="stack">
      <div>
        <h2>{t.access}</h2>
        <p className="muted">{t.accessLegend}</p>
      </div>
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>{t.service}</th>
              <th>{t.writes}</th>
              <th>{t.reads}</th>
            </tr>
          </thead>
          <tbody>
            {[...services.values()].map(({ node, writes, reads }) => (
              <tr key={node.id}>
                <td>
                  <Link href={hrefOf(base, node)} className="mono">
                    {node.name}
                  </Link>
                </td>
                {cell(t.writesShort, writes)}
                {cell(t.readsShort, reads)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SystemNode({ view, scope, app, locale }: Props & { view: NodeView }) {
  const { node, relations, features, experts, people, shared } = view;
  const t = app.node;
  const { base } = scope;
  const owner = relations.find((r) => r.edge.kind === "owns" && !r.outgoing)?.other;
  const repo = scope.repos.find((r) => r.id === node.repoId);
  const unsure = relations.filter((r) => r.edge.confidence < 0.6).length;
  const facts = [
    node.repo && node.repo !== node.name && node.repo,
    node.kind === "table" && (owner ? format(t.owner, { name: owner.name }) : t.noOwner),
  ].filter(Boolean);
  const stats = [
    [t.connections, relations.length],
    [t.people, people],
    node.language && [t.language, node.language],
    repo && [t.lastScan, formatAgo(repo.lastScanAt, locale, app.repos.never)],
    unsure > 0 && [t.toCheck, unsure],
  ].filter((row) => Array.isArray(row));
  return (
    <>
      <div className="split page-head">
        <div>
          <p className="label">{[app.kinds[node.kind], ...facts].join(" · ")}</p>
          <h1 className="mono">{node.name}</h1>
          <p className={summaryOf(node, locale) ? undefined : "muted"}>{summaryOf(node, locale) ?? app.common.noSummary}</p>
        </div>
        <Link href={`${base}/impact?node=${node.id}`} className="btn primary">
          {app.common.impact}
        </Link>
      </div>
      {shared && (
        <p className="notice">
          {STATE_DOT[shared.state] && <span className={`dot ${STATE_DOT[shared.state]}`} />}
          {format(t.notice[shared.state], { count: shared.directServices })}
        </p>
      )}
      <div className="with-aside">
        <div className="stack">
          {node.kind === "table" && <AccessMatrix relations={relations} app={app} base={base} />}
          <h2>{t.connections}</h2>
          <Connections relations={relations} app={app} base={base} />
        </div>
        <aside className="stack">
          <section className="card pad">
            <dl className="facts">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <dt className="muted">{label}</dt>
                  <dd className="mono">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="card pad">
            <h3 className="label">{app.groups.feature}</h3>
            {features.length ? <NodeChips nodes={features} base={base} /> : <p className="muted">{app.common.none}</p>}
          </section>
          <section className="card pad">
            <h3 className="label">{app.common.experts}</h3>
            <Experts list={experts} base={base} locale={locale} none={app.common.none} />
            {people > 0 && <Link href={`${base}/experts?node=${node.id}`}>{app.common.expertsAll}</Link>}
          </section>
        </aside>
      </div>
    </>
  );
}

async function PersonNode({ id, scope, app, locale }: Props & { id: string }) {
  const [person, graph] = await Promise.all([getPerson(scope, id), getGraph(scope)]);
  if (!person) notFound();
  const t = app.person;
  const { base } = scope;
  const areas = person.areas.flatMap((area) => {
    const node = graph.nodes.get(area.id);
    return node ? [{ ...area, node }] : [];
  });
  const only = areas.filter((a) => a.onlyActive);
  const features = new Map(
    areas.flatMap(({ node }) =>
      (graph.around.get(node.id) ?? [])
        .filter((e) => e.kind === "implements" && e.src === node.id)
        .map((e) => [e.dst, graph.nodes.get(e.dst)!] as const),
    ),
  );
  return (
    <>
      <div className="person-head">
        <Avatar name={person.name} size="lg" />
        <div>
          <p className="label">{app.kinds.person}</p>
          <h1>{person.name}</h1>
          <p className="muted status">
            <span className={`dot ${person.active ? "success" : "warning"}`} />
            {person.active ? app.common.active : app.common.inactive} · {format(t.stats, person)} · {formatAgo(person.lastAt, locale)}
          </p>
        </div>
      </div>
      <div className="with-aside">
        <section className="card list">
          <div className="split list-head">
            <h2>{t.knows}</h2>
            <p className="hint">{t.knowsHint}</p>
          </div>
          <ul>
            {areas.map(({ node, share, commits, reviews, lastAt }) => (
              <li key={node.id}>
                <Link href={hrefOf(base, node)} className="expert area">
                  <span className="who mono">{node.name}</span>
                  <span className="measure">
                    <span className="bar-track" aria-hidden="true">
                      <span style={{ "--share": share } as React.CSSProperties} />
                    </span>
                    <span className="hint mono">
                      {percent(share, locale)} · {format(t.stats, { commits, reviews })} · {formatAgo(lastAt, locale)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <aside className="stack">
          {only.length > 0 && (
            <section className="card pad">
              <h3 className="label">{t.only}</h3>
              <NodeChips nodes={only.map((a) => a.node)} base={base} />
              <p className="hint">{t.onlyText}</p>
            </section>
          )}
          {features.size > 0 && (
            <section className="card pad">
              <h3 className="label">{app.groups.feature}</h3>
              <NodeChips nodes={[...features.values()]} base={base} />
            </section>
          )}
          <section className="card pad">
            <h3 className="label">{t.privacy}</h3>
            <p className="muted">{scope.demo ? t.privacyDemo : t.privacyText}</p>
          </section>
        </aside>
      </div>
    </>
  );
}

/** Page of one node: a service, table, queue, database, external or person. */
export async function NodeScreen({ demo, id }: { demo: Demo | false; id: string }) {
  if (!isNodeId(id)) notFound();
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  const node = graph.nodes.get(id);
  const props = { scope, app, locale };
  if (!node) return <PersonNode id={id} {...props} />;
  if (node.kind === "feature") redirect(hrefOf(scope.base, node));
  if (node.kind === "domain") redirect(`${scope.base}/experts?node=${id}`);
  const view = await getNodeView(scope, id);
  if (!view) notFound();
  return <SystemNode view={view} {...props} />;
}

export async function MissingNode({ base }: { base: string }) {
  const { app } = await getText();
  return (
    <section className="card blank">
      <h1>{app.node.goneTitle}</h1>
      <p className="muted">{app.node.goneText}</p>
      <Link href={`${base}/map`} className="btn">
        {app.node.back}
      </Link>
    </section>
  );
}
