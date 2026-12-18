"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { format, type Dictionary, type Locale } from "@/i18n";
import type { Knot, KnotState, Pendant, Takeaway } from "@/lib/khipu";
import type { KhipuData } from "@/lib/map";
import type { Risk } from "@/lib/people";
import Link from "next/link";
import { Details, relationsOf } from "./ecosystem-map";
import { headlineOf } from "./headline";
import { PersonRow } from "./ui";

const RISK_DOT: Record<Risk, string> = { high: "danger", medium: "warning", low: "success" };
const KNOT_TONE: Record<KnotState, string> = { direct: "warning", no_owner: "info" };

/** Under this the link is drawn broken, as in the map. */
const SURE = 0.8;

/** Color says how it reaches the data, shape says if it only creates it, and a broken line that it is not sure. */
const KnotMark = ({ state, creates, confidence = 1 }: Partial<Pick<Knot, "state" | "creates" | "confidence">>) => (
  <span
    className={`knot ${state ? KNOT_TONE[state] : ""} ${creates ? "creates" : ""} ${confidence < SURE ? "unsure" : ""}`}
    aria-hidden="true"
  />
);

function Ask({ item, text, base }: { item: Takeaway; text: Dictionary["app"]["map"]["khipu"]["contact"]; base: string }) {
  if (!item.contact) return <p className="hint">{text.nobody}</p>;
  const { via } = item.contact;
  return (
    <div>
      <h3 className="label">{text.title}</h3>
      <div className="rows">
        <PersonRow person={item.contact} note={via ? format(text.near, { name: via }) : text.best} base={base} />
      </div>
    </div>
  );
}

/** Long names break after a dot, a dash or an underscore, not in the middle of a word. */
const breakable = (name: string) =>
  name.split(/(?<=[._-])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));

type Props = { khipu: KhipuData; text: Dictionary["app"]; locale: Locale; base: string };

/** The workspace as a khipu, to see where the risks are: the company is the main cord. */
export function KhipuView({ khipu, text, locale, base }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  // Systems that share no data with others make empty cords: they start hidden.
  const [onlyShared, setOnlyShared] = useState(true);
  const panel = useRef<HTMLElement>(null);
  const t = text.map;
  const k = t.khipu;
  const { rows, hidden, takeaways } = khipu;
  const sharing = khipu.pendants.filter(
    (p) => takeaways.some((item) => item.id === p.id) || p.data.some((knot) => !knot.creates && rows.some((row) => row.id === knot.id)),
  );
  // The filter only shows when it hides something.
  const canFilter = sharing.length > 0 && sharing.length < khipu.pendants.length;
  const pendants = onlyShared && canFilter ? sharing : khipu.pendants;
  const nodes = useMemo(() => new Map(khipu.nodes.map((n) => [n.id, n])), [khipu.nodes]);

  if (khipu.pendants.length === 0) return <p className="card pad muted">{t.empty}</p>;

  const current = selected ? nodes.get(selected) : undefined;
  const relations = current ? relationsOf(current.id, khipu.edges, nodes) : [];
  const cord = pendants.find((p) => p.id === selected);
  const around = new Set(relations.map((r) => r.other.id));
  const lit = (p: Pendant) => !current || p.id === selected || (!cord && around.has(p.id));

  const select = (id: string | null) => {
    setSelected(id === selected ? null : id);
    // On narrow screens the details sit below the khipu: bring them into view.
    if (id && window.matchMedia("(max-width: 1199px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest" }));
    }
  };
  /** The line of a row shows only while someone points at it or picks it. */
  const rowProps = (id: string) => ({
    "data-on": id === selected || id === pointed || undefined,
    onPointerEnter: () => setPointed(id),
    onPointerLeave: () => setPointed(null),
  });

  const drawn = pendants.flatMap((p) => p.data.filter((knot) => rows.some((row) => row.id === knot.id)));
  const states = new Set(drawn.map((knot) => knot.state));
  const picked = takeaways.find((item) => item.id === selected);
  return (
    <div className="map-layout khipu-layout">
      <div className="card">
        {takeaways.length > 0 && (
          <div className="split headline">
            <h2>{headlineOf(takeaways[0], k.headline)}</h2>
            <button type="button" className="btn" aria-pressed={takeaways[0].id === selected} onClick={() => select(takeaways[0].id)}>
              {k.details}
            </button>
          </div>
        )}
        {canFilter && (
          <div className="khipu-filter">
            <label className="option">
              <input type="checkbox" checked={onlyShared} onChange={(e) => setOnlyShared(e.target.checked)} />
              {format(k.onlyShared, { count: sharing.length, total: khipu.pendants.length })}
            </label>
          </div>
        )}
        <ul className="legend hint" aria-label={t.legend}>
          <li>
            <KnotMark /> {k.legend.uses}
          </li>
          {states.has("direct") && (
            <li>
              <KnotMark state="direct" /> {k.states.direct}
            </li>
          )}
          {states.has("no_owner") && (
            <li>
              <KnotMark state="no_owner" /> {k.states.no_owner}
            </li>
          )}
          {drawn.some((knot) => knot.creates) && (
            <li>
              <KnotMark creates /> {k.legend.creates}
            </li>
          )}
          {drawn.some((knot) => knot.confidence < SURE) && (
            <li>
              <KnotMark confidence={0} /> {k.legend.unsure}
            </li>
          )}
          <li>
            <span className="nobody" aria-hidden="true">
              0
            </span>
            {k.legend.nobody}
          </li>
        </ul>
        <div className="map-scroll" role="region" aria-label={k.label} tabIndex={0}>
          <div className="pendants" style={{ "--rows": rows.length } as React.CSSProperties}>
            <div className="pendant row-names">
              <span />
              <span className="hint">{k.rows.risk}</span>
              <span className="hint">{k.rows.features}</span>
              <span className="hint">{k.rows.active}</span>
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  title={row.name}
                  aria-pressed={row.id === selected}
                  onClick={() => select(row.id)}
                  {...rowProps(row.id)}
                >
                  <span className="sr-only">{text.kinds[row.kind]} </span>
                  <span className="mono">{breakable(row.name)}</span>
                </button>
              ))}
            </div>
            <ul>
              {pendants.map((p) => {
                const last = rows.findLastIndex((row) => p.data.some((knot) => knot.id === row.id));
                return (
                  <li key={p.id} className={`pendant${lit(p) ? "" : " faded"}`}>
                    <span className="strand" style={{ "--last": last + 1 } as React.CSSProperties} aria-hidden="true" />
                    <button type="button" className="pendant-name" title={p.name} aria-pressed={p.id === selected} onClick={() => select(p.id)}>
                      <span>{p.name}</span>
                    </button>
                    <span className="figure">
                      {p.risk === "high" && <span className="dot danger" />}
                      {p.risk && (
                        <span className={p.risk === "high" ? undefined : "sr-only"}>
                          <span className="sr-only">{k.rows.risk}: </span>
                          {text.experts.risks[p.risk]}
                        </span>
                      )}
                    </span>
                    <span className="figure">
                      {p.features > 0 && p.features}
                      {p.features > 0 && <span className="sr-only"> {k.rows.features}</span>}
                    </span>
                    <span className="figure">
                      {p.active !== null && <span className={p.active ? undefined : "nobody"}>{p.active}</span>}
                      {p.active !== null && <span className="sr-only"> {k.rows.active}</span>}
                    </span>
                    {rows.map((row) => {
                      const knot = p.data.find((d) => d.id === row.id);
                      return (
                        <span key={row.id} className="cell" data-picked={row.id === selected || undefined} {...rowProps(row.id)}>
                          {knot && (
                            // Out of the tab order: its row and its cord have their own buttons.
                            <button type="button" tabIndex={-1} title={row.name} onClick={() => select(row.id)}>
                              <KnotMark {...knot} />
                              <span className="sr-only">
                                {row.name}
                                {knot.state ? ` (${k.states[knot.state]})` : ""}
                                {knot.creates ? ` (${k.legend.creates})` : ""}
                                {knot.confidence < SURE ? ` (${k.legend.unsure})` : ""}
                              </span>
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        {hidden > 0 && <p className="hint khipu-note">{format(k.hidden, { count: hidden })}</p>}
      </div>
      <aside ref={panel} className="card panel" aria-live="polite">
        {current ? (
          <Details
            node={current}
            // Who knows a system already has its own list.
            relations={cord ? relations.filter((r) => r.edge.kind !== "knows") : relations}
            state={khipu.shared.find((table) => table.id === current.id)}
            experts={khipu.experts[current.id] ?? []}
            note={
              <>
                {cord?.risk && (
                  <p className="hint status">
                    <span className={`dot ${RISK_DOT[cord.risk]}`} />
                    {k.rows.risk}: {text.experts.risks[cord.risk]}
                  </p>
                )}
                {picked && <Ask item={picked} text={k.contact} base={base} />}
              </>
            }
            text={text}
            locale={locale}
            base={base}
            onSelect={select}
          />
        ) : (
          <div className="stack">
            {takeaways.length > 0 && (
              <>
                <h2 className="label">{k.first}</h2>
                <ul className="reasons">
                  {takeaways.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="link mono" onClick={() => select(item.id)}>
                        {item.name}
                      </button>
                      {item.tables > 0 && <p className="hint">{format(k.reasons.tables, { count: item.tables })}</p>}
                      {item.people && <p className="hint">{k.reasons[item.people]}</p>}
                      <Ask item={item} text={k.contact} base={base} />
                      <Link href={`${base}/impact?node=${item.id}`} className="btn small">
                        {t.impact}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="hint">{k.hint}</p>
          </div>
        )}
      </aside>
    </div>
  );
}
