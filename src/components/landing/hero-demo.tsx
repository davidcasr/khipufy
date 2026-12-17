"use client";

import { useEffect, useState } from "react";
import { Rich } from "@/components/rich";
import type { Dictionary } from "@/i18n";
import { useSize } from "./use-size";

type Text = Dictionary["hero"];
type SceneId = keyof Text["scenes"];
type State = "chg" | "aff" | "sel";
type Knot = { at: number; table?: string; step?: string };

const knot = (at: number, step?: string): Knot => ({ at, step });
const table = (at: number, name: string): Knot => ({ at, table: name });

/**
 * The live demo, Astronomy Shop: each repo is a cord, its knots are steps of a flow and tables, its end is the person
 * who knows it best. Taken from the hand-labeled answers in tests/accuracy/astronomy-shop.mjs.
 */
const CORDS: { name: string; person: string; knots: Knot[] }[] = [
  { name: "storefront-web", person: "RV", knots: [knot(0.22, "1")] },
  { name: "checkout", person: "RV", knots: [knot(0.32, "2")] },
  { name: "cart", person: "RV", knots: [knot(0.24)] },
  { name: "currency", person: "XG", knots: [knot(0.3)] },
  { name: "payment", person: "RV", knots: [knot(0.42, "3")] },
  { name: "shipping", person: "XG", knots: [knot(0.5, "4")] },
  { name: "quote", person: "RV", knots: [knot(0.36)] },
  { name: "email", person: "RV", knots: [knot(0.42, "5")] },
  { name: "fraud-detection", person: "RV", knots: [knot(0.28)] },
  { name: "accounting", person: "RV", knots: [knot(0.34, "6"), table(0.56, "accounting.order")] },
  {
    name: "legacy-backoffice",
    person: "LF",
    knots: [knot(0.26), table(0.56, "accounting.order"), table(0.7, "catalog.products")],
  },
  { name: "product-catalog", person: "RV", knots: [knot(0.24), table(0.7, "catalog.products")] },
];
const TABLE_AT = 0.56;
const TABLE = "accounting.order";

const ORDER: SceneId[] = ["impact", "expert", "explain"];
const VIEW: Record<SceneId, { cords: Record<string, State>; hit?: string; route?: boolean; dots: string[] }> = {
  impact: {
    cords: { "legacy-backoffice": "chg", accounting: "aff" },
    hit: TABLE,
    dots: ["var(--danger)", "var(--warning)", "var(--text-muted)"],
  },
  expert: { cords: { accounting: "sel", "legacy-backoffice": "aff" }, dots: ["var(--text)", "var(--warning)"] },
  explain: {
    cords: {
      "storefront-web": "sel",
      checkout: "sel",
      payment: "sel",
      shipping: "sel",
      email: "sel",
      accounting: "sel",
    },
    route: true,
    dots: ["var(--text)"],
  },
};
const PEOPLE = [
  ["RV", "Ramiro V."],
  ["LF", "Lucia F."],
];
/** Who knows the checkout of the live demo, as its feature page shows it: part of what is known. */
export const RANKING = [
  { person: "RV", width: "88%", score: "29%" },
  { person: "ES", width: "67%", score: "22%" },
  { person: "QU", width: "33%", score: "11%" },
];

const TYPE_MS = 28;
const HOLD_MS = 10_000;

export function Ranking() {
  return (
    <div className="rank">
      {RANKING.map(({ person, width, score }) => (
        <div key={person}>
          <span className="av">{person}</span>
          <div className="t">
            <i style={{ width }} />
          </div>
          <span>{score}</span>
        </div>
      ))}
    </div>
  );
}

function Khipu({ scene, active, label }: { scene: SceneId; active: boolean; label: string }) {
  const [ref, size] = useSize<SVGSVGElement>();
  const { width, height } = size ?? { width: 838, height: 500 };
  const narrow = width < 560;
  const top = 56;
  const bottom = height - 70;
  const left = narrow ? 40 : 110;
  const right = width - (narrow ? 22 : 48);
  const step = (right - left) / (CORDS.length - 1);
  const y = (at: number) => top + (bottom - top) * (0.26 + at * 0.74);
  const view = VIEW[scene];
  const tableY = y(TABLE_AT);
  const route = CORDS.flatMap((cord, i) =>
    cord.knots.filter((k) => k.step).map((k) => ({ step: k.step!, x: left + i * step, y: y(k.at) })),
  ).sort((a, b) => a.step.localeCompare(b.step));

  return (
    <svg ref={ref} role="img" aria-label={label}>
      <path
        d={`M${left - 30} ${top} H ${right + 30}`}
        fill="none"
        stroke="var(--text)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <text x={left - 30} y={top - 16} className="org">
        khipufy-demo
      </text>
      <line
        className={`tline${active && view.hit ? " on" : ""}`}
        x1={left - (narrow ? 0 : 24)}
        y1={tableY}
        x2={right}
        y2={tableY}
      />
      <text className={`tlabel${active && view.hit ? " on" : ""}`} x={left - (narrow ? 0 : 24)} y={tableY - 8}>
        {TABLE}
      </text>
      {CORDS.map((cord, i) => {
        const x = left + i * step;
        const d = `M${x} ${top} V ${bottom}`;
        const state = view.cords[cord.name];
        return (
          <g key={cord.name} className={`cg ${active ? (state ? `${state} on` : "dim") : ""}`}>
            <path className="cord" d={d} />
            <path className="flow" pathLength="1" d={d} />
            {cord.knots.map((k) =>
              k.table ? (
                <rect
                  key={k.at}
                  className={`tbl${active && k.table === view.hit ? " hit" : ""}`}
                  x={x - 6}
                  y={y(k.at) - 6}
                  width="12"
                  height="12"
                  rx="3"
                />
              ) : (
                <circle
                  key={k.at}
                  className={`knot${active && view.route && k.step ? " stp" : ""}`}
                  cx={x}
                  cy={y(k.at)}
                  r={narrow ? 4 : 5}
                />
              ),
            )}
            <circle className="pp" cx={x} cy={bottom + 16} r={narrow ? 10 : 12} />
            <text className="ppt" x={x} y={bottom + 19.5} textAnchor="middle">
              {cord.person}
            </text>
            <text className="nm" transform={`translate(${x + (narrow ? 6 : 9)} ${top + 14}) rotate(90)`}>
              {cord.name}
            </text>
          </g>
        );
      })}
      <path
        className={`route${active && view.route ? " on" : ""}`}
        d={route.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ")}
      />
    </svg>
  );
}

function Answer({ scene, text }: { scene: SceneId; text: Text }) {
  const { meta, title, points, flow, source } = text.scenes[scene];
  return (
    <div className="anim">
      <div className="t">
        <i />
        {meta}
      </div>
      <p className="at">
        <Rich text={title} />
      </p>
      {flow.length > 0 && (
        <div className="flowv">
          {flow.map((item) => (
            <div key={item}>{item}</div>
          ))}
        </div>
      )}
      <ul>
        {points.map((point, i) => (
          <li key={point}>
            <b style={{ background: VIEW[scene].dots[i] }} />
            <span>
              <Rich text={point} />
            </span>
          </li>
        ))}
      </ul>
      {scene === "impact" && (
        <div>
          <p className="mute tell">{text.tellFirst}</p>
          <div className="ppl">
            {PEOPLE.map(([initials, name]) => (
              <span className="pc" key={initials}>
                <span className="av">{initials}</span>
                {name}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="src">
        {source.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </div>
  );
}

export function HeroDemo({ text }: { text: Text }) {
  const [scene, setScene] = useState<SceneId>("impact");
  // Letters typed so far; null once the question is complete and the answer shows.
  const [typed, setTyped] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const question = text.scenes[scene].question;

  const play = (next: SceneId) => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setScene(next);
    setTyped(still ? null : 0);
  };

  useEffect(() => {
    if (typed === null) return;
    const timer = setTimeout(
      () => setTyped(typed < question.length ? typed + 1 : null),
      typed < question.length ? TYPE_MS : 250,
    );
    return () => clearTimeout(timer);
  }, [typed, question]);

  useEffect(() => {
    if (!auto || typed !== null || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => {
      setScene(ORDER[(ORDER.indexOf(scene) + 1) % ORDER.length]);
      setTyped(0);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [auto, typed, scene]);

  const active = typed === null;
  return (
    <div className="stage" id="stage">
      <div className="cmd">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
        <span className="typed">
          {active ? question : question.slice(0, typed)}
          <span className="caret" />
        </span>
      </div>
      <div className="chips" role="group" aria-label={text.questions}>
        {ORDER.map((id) => (
          <button
            key={id}
            type="button"
            className="chip"
            aria-pressed={id === scene}
            onClick={() => {
              setAuto(false);
              play(id);
            }}
          >
            {text.scenes[id].chip}
          </button>
        ))}
      </div>
      <div className="board">
        <div className="fig">
          <Khipu scene={scene} active={active} label={text.figure} />
          <div className="legend">
            <span>
              <b style={{ background: "var(--danger)" }} />
              {text.changed}
            </span>
            <span>
              <b style={{ background: "var(--warning)" }} />
              {text.affected}
            </span>
            <span>
              <b style={{ background: "var(--text)" }} />
              {text.selected}
            </span>
          </div>
        </div>
        {/* Announced only when the visitor picks a question, not on every automatic change. */}
        <div className={`ans${active ? "" : " wait"}`} aria-live={auto ? "off" : "polite"}>
          <Answer key={scene} scene={scene} text={text} />
        </div>
      </div>
    </div>
  );
}
