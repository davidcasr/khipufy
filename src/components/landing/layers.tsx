import { Fragment } from "react";

const CENTER = 300;
const HALF_WIDTH = 230;
const HALF_HEIGHT = 86;
const [PRODUCT, SYSTEM, PEOPLE] = [90, 235, 380];

const FEATURES = [
  [-0.5, -0.4],
  [0.35, -0.5],
  [0.1, 0.45],
];
const SERVICES = [...FEATURES, [-0.55, 0.35], [0.6, 0.2], [-0.1, -0.05]];
const PERSONS = [...FEATURES, [0.6, 0.2]];
const LINKS = [
  [0, 5],
  [1, 5],
  [2, 5],
  [3, 5],
  [4, 1],
  [3, 2],
];

const project = ([u, v]: number[], plane: number) => ({
  x: CENTER + ((u - v) * HALF_WIDTH) / 2,
  y: plane + ((u + v) * HALF_HEIGHT) / 2,
});
const plane = (y: number) =>
  `${CENTER},${y - HALF_HEIGHT} ${CENTER + HALF_WIDTH},${y} ${CENTER},${y + HALF_HEIGHT} ${CENTER - HALF_WIDTH},${y}`;

/** Three stacked planes: product, system and people, joined by the features that cross them. */
export function Layers({ names }: { names: string[] }) {
  const label = (y: number, name: string | undefined) => (
    <text className="lbl" x={CENTER - HALF_WIDTH - 8} y={y} textAnchor="end" dominantBaseline="middle">
      {name}
    </text>
  );
  return (
    <svg className="iso" viewBox="-60 0 660 470" aria-hidden="true">
      {label(PEOPLE, names[2])}
      {label(SYSTEM, names[1])}
      {label(PRODUCT, names[0])}
      <polygon className="pl" points={plane(PEOPLE)} />
      {PERSONS.map((at, i) => {
        const { x, y } = project(at, PEOPLE);
        return <circle key={i} className="pn" cx={x} cy={y} r="10" />;
      })}
      <polygon className="pl" points={plane(SYSTEM)} />
      {LINKS.map(([from, to]) => {
        const a = project(SERVICES[from], SYSTEM);
        const b = project(SERVICES[to], SYSTEM);
        return <line key={`${from}-${to}`} className="lk" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      })}
      {SERVICES.map((at, i) => {
        const { x, y } = project(at, SYSTEM);
        return i === 5 ? (
          <rect key={i} x={x - 9} y={y - 9} width="18" height="18" rx="4" fill="var(--text)" />
        ) : (
          <circle key={i} className="nd" cx={x} cy={y} r="8" />
        );
      })}
      <polygon className="pl top" points={plane(PRODUCT)} />
      {FEATURES.map((at, i) => {
        const top = project(at, PRODUCT);
        const bottom = project(at, PEOPLE);
        return (
          <Fragment key={i}>
            <rect className="ft" x={top.x - 16} y={top.y - 7} width="32" height="14" rx="7" />
            <line className="vt" x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} />
            <circle className={`spark s${i}`} r="3" cx={top.x} cy={top.y} />
          </Fragment>
        );
      })}
    </svg>
  );
}
