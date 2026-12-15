import Link from "next/link";
import { format, type Dictionary, type Locale } from "@/i18n";
import type { Basis, Evidence, GraphNode, NodeKind, Target } from "@/lib/graph";
import type { Layers } from "@/lib/layers";
import type { Expert } from "@/lib/people";

/** Line icons on a 24px grid, drawn at 16px. */
export const ICONS = {
  home: "M3 10.5 12 3l9 7.5V21H3z",
  map: "M5 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4M19 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4M12 16a2 2 0 1 0 0 4 2 2 0 1 0 0-4M7 6h10M6 8l5 8M18 8l-5 8",
  ask: "M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z",
  impact: "M13 2 4 14h7l-1 8 9-12h-7z",
  features: "m12 3 9 5-9 5-9-5zM3 13l9 5 9-5",
  experts:
    "M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.6",
  settings:
    "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4M10 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M18 16a2 2 0 1 0 0 4 2 2 0 1 0 0-4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M21 21l-5-5",
  menu: "M4 6h16M4 12h16M4 18h16",
  switch: "m7 9 5-5 5 5M7 15l5 5 5-5",
  check: "m5 12 5 5 9-10",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  signOut: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h9",
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function PageHead({ title, lead, children }: { title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="split page-head">
      <div>
        <h1>{title}</h1>
        {lead && <p className="muted">{lead}</p>}
      </div>
      {children}
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

export function Avatar({ name, size }: { name: string; size?: "md" | "lg" }) {
  return (
    <span className={`avatar ${size ?? ""}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Solid when sure, dashed when likely, dotted when someone should check it by hand. */
export function dashOf(confidence: number | null) {
  if (confidence === null || confidence >= 0.8) return undefined;
  return confidence >= 0.6 ? "8 6" : "1 7";
}

export function LineSample({ confidence, direct }: { confidence: number | null; direct?: boolean }) {
  return (
    <svg className={direct ? "line-sample direct" : "line-sample"} viewBox="0 0 24 8" aria-hidden="true">
      <line
        x1="1"
        y1="4"
        x2="23"
        y2="4"
        strokeDasharray={dashOf(confidence)}
        className={confidence !== null && confidence < 0.6 ? "dots" : undefined}
      />
    </svg>
  );
}

export const percent = (value: number, locale: Locale) =>
  new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(value);

export const listOf = (items: string[], locale: Locale) => new Intl.ListFormat(locale, { type: "conjunction" }).format(items);

/**
 * File and line behind a link, what the rule saw there and in which commit. Opens that commit on GitHub when
 * the repo is there.
 */
export function EvidenceList({ list }: { list: Evidence[] }) {
  return (
    <ul className="evidence">
      {list.map(({ label, href, why, commit }) => (
        <li key={label}>
          <span className="mono">
            {href ? (
              <a href={href} target="_blank" rel="noreferrer">
                {label}
              </a>
            ) : (
              label
            )}
          </span>
          {(why || commit) && <span className="why">{[why, commit].filter(Boolean).join(" · ")}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Why the model linked two nodes: the facts of the repo it cited that exist. */
export function basisText(basis: Basis[] | null, t: Dictionary["app"]["evidence"], locale: Locale) {
  if (basis === null) return t.byModelOld;
  if (basis.length === 0) return t.byModelNone;
  return format(t.byModel, { facts: listOf(basis.map(({ kind, name }) => format(t.facts[kind], { name })), locale) });
}

type LayersText = Dictionary["app"]["ask"]["layers"];

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="layer-row">
      <h3 className="label">{title}</h3>
      <div className="layer-body">{children}</div>
    </div>
  );
}

const More = ({ count, t }: { count: number; t: LayersText }) => (count > 0 ? <p className="hint">{format(t.more, { count })}</p> : null);

/** One node in the product, the system and the people at once: the answer to "who knows payments?" in one card. */
export function LayersCard({ layers, t, base }: { layers: Layers; t: LayersText; base: string }) {
  const { features, domains, services, data, people, more } = layers;
  return (
    <section className="card pad layers-card" aria-label={t.title}>
      <h2 className="label">{t.title}</h2>
      <Row title={t.product}>
        {features.length ? <NodeChips nodes={features} base={base} /> : <p className="muted">{t.noFeatures}</p>}
        <More count={more.features} t={t} />
        {domains.length > 0 && <p className="hint">{format(t.domain, { name: domains.map((d) => d.name).join(", ") })}</p>}
      </Row>
      <Row title={t.system}>
        {services.length ? (
          <>
            <p className="hint">{t.services}</p>
            <NodeChips nodes={services} base={base} />
            <More count={more.services} t={t} />
          </>
        ) : (
          <p className="muted">{t.noSystems}</p>
        )}
        {data.length > 0 && (
          <>
            <p className="hint">{t.data}</p>
            <NodeChips nodes={data} base={base} />
            <More count={more.data} t={t} />
          </>
        )}
      </Row>
      <Row title={t.people}>
        {people.length ? (
          <div className="people-chips">
            {people.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                base={base}
                note={[format(t.stats, p), !p.active && t.inactive].filter(Boolean).join(" · ")}
              />
            ))}
          </div>
        ) : (
          <p className="muted">{t.noPeople}</p>
        )}
        <More count={more.people} t={t} />
      </Row>
    </section>
  );
}

/** Address of a node. A feature opens in the feature list. */
export function hrefOf(base: string, { id, kind }: { id: string; kind: NodeKind }) {
  return kind === "feature" ? `${base}/features?node=${id}` : `${base}/node/${id}`;
}

export function NodeChips({ nodes, base }: { nodes: { id: string; kind: NodeKind; name: string; direct?: boolean }[]; base: string }) {
  return (
    <ul className="chips">
      {nodes.map((node) => (
        <li key={node.id}>
          <Link href={hrefOf(base, node)} className="chip">
            {node.direct && <span className="dot warning" />}
            {node.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A person in a side card, with one line under the name. */
export function PersonRow({ person, note, base }: { person: { id: string; name: string }; note?: React.ReactNode; base: string }) {
  return (
    <Link href={`${base}/node/${person.id}`} className="person-row">
      <Avatar name={person.name} />
      <span>
        {person.name}
        {note && <span className="hint mono">{note}</span>}
      </span>
    </Link>
  );
}

export function Experts({ list, base, locale, none }: { list: Expert[]; base: string; locale: Locale; none: string }) {
  if (list.length === 0) return <p className="muted">{none}</p>;
  return (
    <div className="rows">
      {list.map((p) => (
        <PersonRow key={p.id} person={p} base={base} note={percent(p.share, locale)} />
      ))}
    </div>
  );
}

/** Everything someone can pick, grouped by kind. */
export function TargetSelect({
  targets,
  groups,
  ...select
}: { targets: Target[]; groups: Dictionary["app"]["groups"] } & React.ComponentProps<"select">) {
  const kinds = (Object.keys(groups) as NodeKind[]).filter((kind) => targets.some((t) => t.kind === kind));
  return (
    <select {...select}>
      {select.children}
      {kinds.map((kind) => (
        <optgroup key={kind} label={groups[kind]}>
          {targets
            .filter((t) => t.kind === kind)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}

export type Cord = { id: string; name: string; href: string; tone: "danger" | "warning" | "info"; confidence: number; note: string };

/** The khipu of one node: it is the main cord, and what depends on it hangs from it. */
export function CordDrawing({ name, label, cords, tone }: { name: string; label: string; cords: Cord[]; tone: Cord["tone"] }) {
  return (
    <figure className={`card cords tone-${tone}`} aria-label={label}>
      <figcaption className="mono">{name}</figcaption>
      <ul>
        {cords.map((cord) => (
          <li key={cord.id} className={`tone-${cord.tone}`}>
            <svg viewBox="0 0 24 96" aria-hidden="true">
              <line x1="12" y1="0" x2="12" y2="96" strokeDasharray={dashOf(cord.confidence)} className={cord.confidence < 0.6 ? "dots" : undefined} />
              <circle cx="12" cy="56" r="6" />
            </svg>
            <Link href={cord.href} className="mono">
              {cord.name}
            </Link>
            <span className="hint mono">{cord.note}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export type KhipuCord = { name: string; state: "empty" | "busy" | "ready"; knots: number };

/** Drawing of the workspace: a main cord and one pendant per repo, with a knot per thing found. */
export function Khipu({ cords, label }: { cords: KhipuCord[]; label: string }) {
  // With no repos yet, seven loose cords show what is going to happen.
  const drawn = cords.length ? cords.slice(0, 16) : Array.from({ length: 7 }, (): KhipuCord => ({ name: "", state: "empty", knots: 0 }));
  const gap = 288 / (drawn.length + 1);
  return (
    <svg className="khipu" viewBox="0 0 320 260" role="img" aria-label={label}>
      <line x1="16" y1="24" x2="304" y2="24" className="main" />
      {drawn.map(({ state, knots }, i) => {
        const x = 16 + gap * (i + 1);
        // Pendants of different lengths, always the same for the same place.
        const end = 130 + ((i * 53) % 100);
        const count = Math.min(knots, 5);
        return (
          <g key={i} className={state}>
            <line x1={x} y1="24" x2={x} y2={end} strokeDasharray={state === "empty" ? "8 6" : undefined} />
            {Array.from({ length: count }, (_, k) => (
              <circle key={k} cx={x} cy={48 + ((end - 56) * (k + 1)) / (count + 1)} r="4" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** Says what a link is, from the side of the node that depends on it: "Reads accounting.order". */
export function relationText(app: Dictionary["app"], kind: string, outgoing: boolean) {
  const words = outgoing ? app.relations.out : app.relations.in;
  return words[kind as keyof typeof words] ?? kind;
}

export function summaryOf(node: Pick<GraphNode, "summary">, locale: Locale) {
  return node.summary[locale] || node.summary.en || null;
}

/** "a, b and 3 more" */
export function shortList(names: string[], max: number, locale: Locale, more: string) {
  const shown = names.length > max ? [...names.slice(0, max), format(more, { count: names.length - max })] : names;
  return listOf(shown, locale);
}

export type Query = Record<string, string | string[] | undefined>;
export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
