"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { format, type Dictionary, type Locale } from "@/i18n";
import type { NodeKind, SharedTable } from "@/lib/graph";
import type { MapData, MapEdge, MapLayer, MapNode } from "@/lib/map";
import { basisText, dashOf, EvidenceList, hrefOf, Icon, LineSample, PersonRow, relationText, summaryOf } from "./ui";

type App = Dictionary["app"];

const COLUMN: Record<MapLayer, Partial<Record<NodeKind, number>>> = {
  system: { service: 0, repo: 0, topic: 1, table: 2, database: 3, external: 3 },
  product: { domain: 0, feature: 1, service: 2, repo: 2 },
  people: { person: 0, service: 1, repo: 1 },
};
/**
 * Left edge and width of each column, in % of the map. The space between two columns is where the
 * cords turn. The systems leave room on their left for the calls between them.
 */
const COLUMNS: Record<MapLayer, [number, number][]> = {
  system: [[8, 22], [35, 12], [51, 27], [84, 16]],
  product: [[0, 22], [34, 30], [76, 24]],
  people: [[0, 32], [64, 36]],
};
const STATE_DOT = { direct: "warning", no_owner: "info", shared: "" } as const;
const ZOOMS = [0.75, 1, 1.25, 1.5];

type Placed = MapNode & { column: number; row: number };

const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : Infinity);

/** Columns by kind; inside each, nodes sit near what they connect to, so fewer cords cross. */
function layout(layer: MapLayer, nodes: MapNode[], edges: MapEdge[]) {
  const neighbors = new Map<string, string[]>();
  for (const { src, dst } of edges) {
    neighbors.set(src, [...(neighbors.get(src) ?? []), dst]);
    neighbors.set(dst, [...(neighbors.get(dst) ?? []), src]);
  }
  const columns: MapNode[][] = COLUMNS[layer].map(() => []);
  for (const node of nodes) columns[COLUMN[layer][node.kind] ?? 0].push(node);
  // Positions go from 0 to 1, so a short column and a tall one can be compared.
  const rank = new Map<string, number>();
  const number = (list: MapNode[]) => list.forEach((n, i) => rank.set(n.id, (i + 0.5) / list.length));
  const order = (column: number) => {
    const own = new Set(columns[column].map((n) => n.id));
    const score = new Map(
      columns[column].map((n) => {
        const others = (neighbors.get(n.id) ?? []).filter((id) => !own.has(id) && rank.has(id));
        return [n.id, average(others.map((id) => rank.get(id)!))];
      }),
    );
    columns[column].sort((a, b) => score.get(a.id)! - score.get(b.id)! || a.name.localeCompare(b.name));
    number(columns[column]);
  };
  const anchor = layer === "system" ? 0 : columns.length - 1;
  number(columns[anchor].sort((a, b) => a.name.localeCompare(b.name)));
  const rest = columns.map((_, i) => i).filter((i) => i !== anchor);
  for (const column of [...rest, anchor, ...rest, anchor, ...rest]) order(column);

  const rows = Math.max(1, ...columns.map((c) => c.length));
  const placed = new Map<string, Placed>();
  columns.forEach((list, column) => {
    // Short columns sit in the middle of the tallest one.
    const offset = (rows - list.length) / 2;
    list.forEach((n, i) => placed.set(n.id, { ...n, column, row: offset + i }));
  });
  return { placed, rows };
}

/** A cord with right angles. Each source turns at its own place, so cords don't pile up. */
function route(layer: MapLayer, a: Placed, b: Placed, rows: number): string {
  const columns = COLUMNS[layer];
  const lane = 0.1 + (0.75 * (a.row + 0.5)) / rows;
  if (a.column === b.column) {
    const [x] = columns[a.column];
    return `M${x} ${a.row + 0.35}H${x * lane}V${b.row + 0.65}H${x}`;
  }
  const [left, right] = a.column < b.column ? [a, b] : [b, a];
  const [x, width] = columns[left.column];
  const gapStart = columns[right.column - 1][0] + columns[right.column - 1][1];
  const end = columns[right.column][0];
  return `M${x + width} ${left.row + 0.5}H${gapStart + (end - gapStart) * lane}V${right.row + 0.5}H${end}`;
}

function SharedTables({ shared, text, onSelect }: { shared: SharedTable[]; text: App["map"]; onSelect: (id: string) => void }) {
  const direct = shared.filter((t) => t.state === "direct").length;
  return (
    <section className="stack">
      <div>
        <h2>{text.sharedTitle}</h2>
        <p className="muted">{`${format(text.sharedLead, { count: shared.length })} ${format(text.sharedDirect, { count: direct })}`}</p>
      </div>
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
    </section>
  );
}

export type Relation = { edge: MapEdge; other: MapNode; outgoing: boolean };
type DetailsProps = {
  node: MapNode;
  relations: Relation[];
  state: SharedTable | undefined;
  experts: { id: string; name: string; active: boolean }[];
  /** One more line under the title. */
  note?: React.ReactNode;
  text: App;
  locale: Locale;
  base: string;
  onSelect: (id: string | null) => void;
};

/** Every link of a node, seen from it. */
export function relationsOf(id: string, edges: MapEdge[], nodes: Map<string, MapNode>): Relation[] {
  return edges.flatMap((edge) => {
    const outgoing = edge.src === id;
    if (!outgoing && edge.dst !== id) return [];
    const other = nodes.get(outgoing ? edge.dst : edge.src);
    return other ? [{ edge, other, outgoing }] : [];
  });
}

export function Details({ node, relations, state, experts, note, text, locale, base, onSelect }: DetailsProps) {
  const t = text.map;
  const groups = new Map<string, Relation[]>();
  for (const r of relations) {
    const label = relationText(text, r.edge.kind, r.outgoing);
    groups.set(label, [...(groups.get(label) ?? []), r]);
  }
  const summary = summaryOf(node, locale);
  // People and domains have no summary, and nothing depends on them.
  const plain = node.kind === "person" || node.kind === "domain";
  return (
    <div className="stack">
      <div className="split">
        <p className="label">{text.kinds[node.kind]}</p>
        <button type="button" className="btn small" onClick={() => onSelect(null)}>
          {t.clear}
        </button>
      </div>
      <h2 className="node-title">{node.name}</h2>
      {state && (
        <p className="status hint">
          {STATE_DOT[state.state] && <span className={`dot ${STATE_DOT[state.state]}`} />}
          {t.states[state.state]}
        </p>
      )}
      {note}
      {!plain && <p className={summary ? undefined : "muted"}>{summary ?? text.common.noSummary}</p>}
      <div className="panel-actions">
        {!plain && node.kind !== "feature" && (
          <Link href={`${base}/impact?node=${node.id}`} className="btn small">
            {t.impact}
          </Link>
        )}
        <Link href={hrefOf(base, node)} className="btn small">
          {t.open}
        </Link>
      </div>
      {experts.length > 0 && (
        <div>
          <h3 className="label">{t.knows}</h3>
          <div className="rows">
            {experts.map((p) => (
              <PersonRow key={p.id} person={p} note={p.active ? undefined : text.experts.gone} base={base} />
            ))}
          </div>
        </div>
      )}
      {[...groups].map(([label, list]) => (
        <div key={label} className="relations">
          <h3 className="label">{label}</h3>
          <ul>
            {list.map(({ edge, other }) => (
              <li key={edge.id}>
                <button type="button" className="link mono status" onClick={() => onSelect(other.id)}>
                  {edge.direct && <span className="dot warning" />}
                  {other.name}
                </button>
                {edge.confidence !== null && (
                  <p className="hint status">
                    <LineSample confidence={edge.confidence} direct={edge.direct === true} />
                    {text.common.confidence} {edge.confidence.toFixed(2)}
                    {edge.direct && ` · ${text.common.direct}`}
                    {edge.method === "llm" && ` · ${text.common.byModel}`}
                  </p>
                )}
                {edge.evidence.length > 0 && <EvidenceList list={edge.evidence} />}
                {edge.kind === "implements" && edge.method === "llm" && <p className="hint">{basisText(edge.basis, text.evidence, locale)}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function EcosystemMapView({ map, text, locale, base }: { map: MapData; text: App; locale: Locale; base: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyDirect, setOnlyDirect] = useState(false);
  const [zoom, setZoom] = useState(1);
  const panel = useRef<HTMLElement>(null);
  const t = text.map;
  const { layer } = map;

  const shared = useMemo(() => new Map(map.shared.map((table) => [table.id, table])), [map.shared]);
  const hasDirect = map.edges.some((e) => e.direct);
  const { nodes, edges } = useMemo(() => {
    if (!onlyDirect) return map;
    const direct = map.edges.filter((e) => e.direct);
    const kept = new Set(direct.flatMap((e) => [e.src, e.dst]));
    return { nodes: map.nodes.filter((n) => kept.has(n.id)), edges: direct };
  }, [map, onlyDirect]);
  const { placed, rows } = useMemo(() => layout(layer, nodes, edges), [layer, nodes, edges]);

  const current = selected ? placed.get(selected) : undefined;
  const relations = current ? relationsOf(current.id, edges, placed) : [];
  const related = new Set(relations.map((r) => r.other.id));

  // A table picked in the list stays visible when the filter hides it.
  const select = (id: string | null) => {
    if (id && !placed.has(id)) setOnlyDirect(false);
    setSelected(id === selected ? null : id);
    // On narrow screens the details sit below the map: bring them into view.
    if (id && window.matchMedia("(max-width: 1199px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest" }));
    }
  };

  if (map.nodes.length === 0) return <p className="card pad muted">{layer === "system" ? t.empty : t.emptyLayer}</p>;

  const step = ZOOMS.indexOf(zoom);
  const columns = COLUMNS[layer];
  return (
    <>
      <div className="map-layout">
        <div className="card">
          <div className="map-tools">
            {hasDirect && (
              <label className="option">
                <input type="checkbox" checked={onlyDirect} onChange={(e) => setOnlyDirect(e.target.checked)} />
                {t.onlyDirect}
              </label>
            )}
            <div className="zoom">
              <button type="button" className="btn small" aria-label={t.zoomOut} disabled={step === 0} onClick={() => setZoom(ZOOMS[step - 1])}>
                <Icon name="minus" />
              </button>
              <button type="button" className="btn small" onClick={() => setZoom(1)}>
                {t.fit}
              </button>
              <button
                type="button"
                className="btn small"
                aria-label={t.zoomIn}
                disabled={step === ZOOMS.length - 1}
                onClick={() => setZoom(ZOOMS[step + 1])}
              >
                <Icon name="plus" />
              </button>
            </div>
          </div>
          <p className="hint map-wide">{t.wide}</p>
          <div className="map-scroll" role="region" aria-label={t.title} tabIndex={0}>
            <div className="map-canvas" style={{ zoom }}>
              <div className="map-columns" aria-hidden="true">
                {t.columns[layer].map((label, i) => (
                  <p key={label} className="label" style={{ "--x": `${columns[i][0]}%` } as React.CSSProperties}>
                    {label}
                  </p>
                ))}
              </div>
              <div className="map" style={{ "--rows": rows } as React.CSSProperties}>
                <svg viewBox={`0 0 100 ${rows}`} preserveAspectRatio="none" aria-hidden="true">
                  {edges.map((edge) => {
                    const a = placed.get(edge.src);
                    const b = placed.get(edge.dst);
                    if (!a || !b) return null;
                    const lit = current && (edge.src === current.id || edge.dst === current.id);
                    const tone = edge.direct ? "direct" : lit ? "lit" : "";
                    const dots = edge.confidence !== null && edge.confidence < 0.6 ? "dots" : "";
                    return (
                      <path
                        key={edge.id}
                        d={route(layer, a, b, rows)}
                        className={`cord ${tone} ${dots} ${current && !lit ? "faded" : ""}`}
                        strokeDasharray={dashOf(edge.confidence)}
                      />
                    );
                  })}
                </svg>
                <ul>
                  {[...placed.values()].map((n) => {
                    const state = shared.get(n.id)?.state;
                    const faded = current && n.id !== current.id && !related.has(n.id);
                    const [x, width] = columns[n.column];
                    return (
                      <li key={n.id} style={{ "--x": `${x}%`, "--width": `${width}%`, "--row": n.row } as React.CSSProperties}>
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
                            {state ? `, ${t.states[state]}` : ""})
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
          {layer !== "people" && (
            <ul className="legend hint" aria-label={t.legend}>
              <li>
                <LineSample confidence={1} /> {t.legendSolid}
              </li>
              <li>
                <LineSample confidence={0.7} /> {t.legendDashed}
              </li>
              <li>
                <LineSample confidence={0.5} /> {t.legendDotted}
              </li>
              {layer === "system" && (
                <li>
                  <LineSample confidence={1} direct /> {t.legendDirect}
                </li>
              )}
            </ul>
          )}
        </div>

        <aside ref={panel} className="card panel" aria-live="polite">
          {current ? (
            <Details
              node={current}
              relations={relations}
              state={shared.get(current.id)}
              experts={layer === "people" ? [] : (map.experts[current.id] ?? [])}
              text={text}
              locale={locale}
              base={base}
              onSelect={select}
            />
          ) : (
            <p className="muted">{t.selectHint}</p>
          )}
        </aside>
      </div>
      {map.shared.length > 0 && <SharedTables shared={map.shared} text={t} onSelect={select} />}
    </>
  );
}
