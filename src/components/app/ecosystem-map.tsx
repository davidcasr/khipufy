"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { format, type Dictionary, type Locale } from "@/i18n";
import type { EcosystemMap, MapEdge, MapKind, MapNode, SharedTable } from "@/lib/graph";

type Text = Dictionary["app"]["map"];

/** Systems on the left, what they touch to the right: straight cords, like a khipu. */
const COLUMN: Record<MapKind, number> = { service: 0, repo: 0, topic: 1, table: 2, database: 3, external: 3 };
/** Left edge and width of each column, in % of the map: queue and external names are shorter. */
const COLUMNS = [
  [0, 30],
  [30, 18],
  [48, 30],
  [78, 22],
] as const;
/** Width of a node, as a share of its column: the rest is room for the cords. */
const NODE = 0.86;
const STATE_DOT = { direct: "warning", no_owner: "info", shared: "" } as const;

type Placed = MapNode & { column: number; row: number };

/** Solid when sure, dashed when likely, dotted when someone should check it by hand. */
export function dashOf(confidence: number) {
  if (confidence >= 0.8) return undefined;
  return confidence >= 0.6 ? "8 6" : "1 7";
}

const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : Infinity);

/** Columns by kind; inside each, nodes sit near what they connect to, so fewer cords cross. */
function layout(nodes: MapNode[], edges: MapEdge[]) {
  const neighbors = new Map<string, string[]>();
  for (const { src, dst } of edges) {
    neighbors.set(src, [...(neighbors.get(src) ?? []), dst]);
    neighbors.set(dst, [...(neighbors.get(dst) ?? []), src]);
  }
  const columns: MapNode[][] = COLUMNS.map(() => []);
  for (const node of nodes) columns[COLUMN[node.kind]].push(node);
  const rank = new Map<string, number>();
  const order = (column: number) => {
    const list = columns[column];
    const score = new Map(list.map((n) => [n.id, average((neighbors.get(n.id) ?? []).map((id) => rank.get(id)).filter((r) => r !== undefined) as number[])]));
    list.sort((a, b) => score.get(a.id)! - score.get(b.id)! || a.name.localeCompare(b.name));
    list.forEach((n, i) => rank.set(n.id, i));
  };
  columns[0].sort((a, b) => a.name.localeCompare(b.name)).forEach((n, i) => rank.set(n.id, i));
  for (const column of [2, 1, 3, 0, 2, 1, 3]) order(column);

  const rows = Math.max(1, ...columns.map((c) => c.length));
  const placed = new Map<string, Placed>();
  columns.forEach((list, column) => {
    // Short columns sit in the middle of the tallest one.
    const offset = (rows - list.length) / 2;
    list.forEach((n, i) => placed.set(n.id, { ...n, column, row: offset + i }));
  });
  return { placed, rows };
}

function LineSample({ confidence, direct }: { confidence: number; direct?: boolean }) {
  return (
    <svg className={direct ? "line-sample direct" : "line-sample"} viewBox="0 0 24 8" aria-hidden="true">
      <line x1="1" y1="4" x2="23" y2="4" strokeDasharray={dashOf(confidence)} className={confidence < 0.6 ? "dots" : undefined} />
    </svg>
  );
}

function SharedTables({ shared, text, onSelect }: { shared: SharedTable[]; text: Text; onSelect: (id: string) => void }) {
  const direct = shared.filter((t) => t.state === "direct").length;
  return (
    <section className="stack">
      <div>
        <h2>{text.sharedTitle}</h2>
        <p className="muted">
          {shared.length === 0
            ? text.sharedNone
            : `${format(text.sharedLead, { count: shared.length })} ${format(text.sharedDirect, { count: direct })}`}
        </p>
      </div>
      {shared.length > 0 && (
        <div className="card table">
          <table>
            <thead>
              <tr>
                <th>{text.table}</th>
                <th>{text.owner}</th>
                <th>{text.repos}</th>
                <th>{text.writers}</th>
                <th>{text.directSystems}</th>
              </tr>
            </thead>
            <tbody>
              {shared.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button type="button" className="link mono status" onClick={() => onSelect(t.id)}>
                      {STATE_DOT[t.state] && <span className={`dot ${STATE_DOT[t.state]}`} />}
                      {t.name}
                      <span className="sr-only"> ({text.states[t.state]})</span>
                    </button>
                  </td>
                  <td className="mono">{t.owner ?? text.unknownOwner}</td>
                  <td className="mono">{t.repos}</td>
                  <td className="mono">{t.writerRepos}</td>
                  <td className="mono">{t.directServices}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type Relation = { edge: MapEdge; other: MapNode; outgoing: boolean };

function Details({
  node,
  relations,
  state,
  text,
  locale,
  expertsHref,
  onSelect,
}: {
  node: MapNode;
  relations: Relation[];
  state: SharedTable | undefined;
  text: Text;
  locale: Locale;
  expertsHref: string;
  onSelect: (id: string | null) => void;
}) {
  const groups = new Map<string, Relation[]>();
  for (const r of relations) {
    const label = (r.outgoing ? text.relations.out : text.relations.in)[r.edge.kind as keyof Text["relations"]["out"]] ?? r.edge.kind;
    groups.set(label, [...(groups.get(label) ?? []), r]);
  }
  const summary = node.summary[locale] ?? node.summary.en;
  return (
    <div className="stack">
      <div className="split">
        <p className="label">{text.kinds[node.kind]}</p>
        <button type="button" className="btn" onClick={() => onSelect(null)}>
          {text.clear}
        </button>
      </div>
      <h3 className="node-title">{node.name}</h3>
      {node.repo && node.kind !== "repo" && (
        <p className="hint">
          {text.repo} <span className="mono">{node.repo}</span>
        </p>
      )}
      {state && (
        <p className="status hint">
          {STATE_DOT[state.state] && <span className={`dot ${STATE_DOT[state.state]}`} />}
          {text.states[state.state]}
        </p>
      )}
      <div>
        <p className="label">{text.summary}</p>
        <p className={summary ? undefined : "muted"}>{summary ?? text.noSummary}</p>
      </div>
      {(node.kind === "service" || node.kind === "repo") && <Link href={expertsHref}>{text.experts}</Link>}
      {[...groups].map(([label, list]) => (
        <div key={label} className="relations">
          <p className="label">{label}</p>
          <ul>
            {list.map(({ edge, other }) => (
              <li key={edge.id}>
                <button type="button" className="link mono status" onClick={() => onSelect(other.id)}>
                  {edge.direct && <span className="dot warning" />}
                  {other.name}
                </button>
                <p className="hint status">
                  <LineSample confidence={edge.confidence} direct={edge.direct === true} />
                  {text.confidence} {edge.confidence.toFixed(2)}
                  {edge.direct && ` · ${text.direct}`}
                  {edge.method === "llm" && ` · ${text.byModel}`}
                </p>
                {edge.evidence.map((e) => (
                  <p key={`${e.path}:${e.line}`} className="hint mono evidence">
                    {e.path}:{e.line}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function EcosystemMapView({
  map,
  text,
  locale,
  expertsBase,
}: {
  map: EcosystemMap;
  text: Text;
  locale: Locale;
  /** Page of the expert finder; the node id goes in ?node= */
  expertsBase: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyShared, setOnlyShared] = useState(false);
  const panel = useRef<HTMLElement>(null);

  const shared = useMemo(() => new Map(map.shared.map((t) => [t.id, t])), [map.shared]);
  const { nodes, edges } = useMemo(() => {
    if (!onlyShared) return map;
    const touching = new Set(
      map.edges.filter((e) => (e.kind === "reads" || e.kind === "writes") && shared.has(e.dst)).map((e) => e.src),
    );
    const kept = new Set([...shared.keys(), ...touching]);
    return {
      nodes: map.nodes.filter((n) => kept.has(n.id)),
      edges: map.edges.filter((e) => kept.has(e.src) && kept.has(e.dst) && e.kind !== "owns"),
    };
  }, [map, onlyShared, shared]);
  const { placed, rows } = useMemo(() => layout(nodes, edges), [nodes, edges]);

  const current = selected ? placed.get(selected) : undefined;
  const relations: Relation[] = current
    ? edges.flatMap((edge) => {
        const outgoing = edge.src === current.id;
        if (!outgoing && edge.dst !== current.id) return [];
        const other = placed.get(outgoing ? edge.dst : edge.src);
        return other ? [{ edge, other, outgoing }] : [];
      })
    : [];
  const related = new Set(relations.map((r) => r.other.id));

  // A table picked in the list stays visible when the filter hides it.
  const select = (id: string | null) => {
    if (id && !placed.has(id)) setOnlyShared(false);
    setSelected(id === selected ? null : id);
    // On narrow screens the details sit below the map: bring them into view.
    if (id && window.matchMedia("(max-width: 1099px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest" }));
    }
  };

  if (map.nodes.length === 0) return <p className="muted">{text.empty}</p>;

  const drawn = edges.flatMap((edge) => {
    const a = placed.get(edge.src);
    const b = placed.get(edge.dst);
    if (!a || !b || a.column === b.column) return [];
    const [left, right] = a.column < b.column ? [a, b] : [b, a];
    const [x, width] = COLUMNS[left.column];
    return [{ edge, x1: x + width * NODE, y1: left.row + 0.5, x2: COLUMNS[right.column][0], y2: right.row + 0.5 }];
  });

  return (
    <div className="stack">
      <SharedTables shared={map.shared} text={text} onSelect={select} />

      <div className="split">
        <label className="option">
          <input type="checkbox" checked={onlyShared} onChange={(e) => setOnlyShared(e.target.checked)} />
          {text.onlyShared}
        </label>
        <ul className="legend hint" aria-label={text.legend}>
          <li>
            <LineSample confidence={1} /> {text.legendSolid}
          </li>
          <li>
            <LineSample confidence={0.7} /> {text.legendDashed}
          </li>
          <li>
            <LineSample confidence={0.5} /> {text.legendDotted}
          </li>
          <li>
            <LineSample confidence={1} direct /> {text.legendDirect}
          </li>
        </ul>
      </div>

      <div className="map-layout">
        <div className="card map-scroll" role="region" aria-label={text.title} tabIndex={0}>
          <p className="hint map-wide">{text.wide}</p>
          <div className="map-columns" aria-hidden="true">
            {text.columns.map((label) => (
              <p key={label} className="label">
                {label}
              </p>
            ))}
          </div>
          <div className="map" style={{ "--rows": rows } as React.CSSProperties} data-selected={current ? "" : undefined}>
            <svg viewBox={`0 0 100 ${rows}`} preserveAspectRatio="none" aria-hidden="true">
              {drawn.map(({ edge, x1, y1, x2, y2 }) => {
                const lit = current && (edge.src === current.id || edge.dst === current.id);
                const tone = edge.direct ? "direct" : lit ? "lit" : "";
                return (
                  <line
                    key={edge.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    className={`cord ${tone} ${edge.confidence < 0.6 ? "dots" : ""} ${current && !lit ? "faded" : ""}`}
                    strokeDasharray={dashOf(edge.confidence)}
                  />
                );
              })}
            </svg>
            <ul>
              {[...placed.values()].map((n) => {
                const state = shared.get(n.id)?.state;
                const faded = current && n.id !== current.id && !related.has(n.id);
                return (
                  <li
                    key={n.id}
                    style={{ "--x": `${COLUMNS[n.column][0]}%`, "--width": `${COLUMNS[n.column][1] * NODE}%`, "--row": n.row } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      className={`node${faded ? " faded" : ""}`}
                      aria-pressed={n.id === selected}
                      title={n.name}
                      onClick={() => select(n.id)}
                    >
                      {state && STATE_DOT[state] && <span className={`dot ${STATE_DOT[state]}`} />}
                      <span className="node-name">{n.name}</span>
                      <span className="sr-only">
                        {" "}
                        ({text.kinds[n.kind]}
                        {state ? `, ${text.states[state]}` : ""})
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <aside ref={panel} className="card panel" aria-live="polite">
          {current ? (
            <Details
              node={current}
              relations={relations}
              state={shared.get(current.id)}
              text={text}
              locale={locale}
              expertsHref={`${expertsBase}?node=${current.id}`}
              onSelect={select}
            />
          ) : (
            <p className="muted">{text.selectHint}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
