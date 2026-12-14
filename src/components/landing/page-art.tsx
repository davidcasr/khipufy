import type { ReactNode } from "react";
import { getDictionary, type Locale } from "@/i18n";
import type { PageKey } from "@/lib/site-pages";

export type ArtName = PageKey | "khipu";
/** Color only marks a graph state, as in the app. */
type Tone = "danger" | "warning";
type CordProps = { from: [number, number]; to: [number, number]; tone?: Tone | "strong" };
type KnotProps = { x: number; y: number; r?: number; tone?: Tone | "quiet" | "ring" };

const TOP = 34;

const Cord = ({ from, to, tone }: CordProps) => (
  <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} className={tone} />
);
const Knot = ({ x, y, r = 4, tone }: KnotProps) => <circle cx={x} cy={y} r={r} className={tone} />;
const Label = ({ x, y, children }: { x: number; y: number; children: ReactNode }) => (
  <text x={x} y={y} textAnchor="middle">
    {children}
  </text>
);
const MainCord = () => <line className="main" x1="20" y1={TOP} x2="380" y2={TOP} />;

const IMPACT_SERVICES = [
  { name: "checkout", x: 56, hit: false },
  { name: "accounting", x: 148, hit: true },
  { name: "legacy-backoffice", x: 252, hit: true },
  { name: "shipping", x: 354, hit: false },
];

function Impact() {
  return (
    <>
      <MainCord />
      {IMPACT_SERVICES.map(({ name, x, hit }) => (
        <g key={name}>
          <Cord from={[x, TOP]} to={[x, 120]} />
          {hit && <Cord from={[x, 152]} to={[200, 224]} tone="danger" />}
          <Knot x={x} y={64} r={3} tone="quiet" />
          <Knot x={x} y={120} tone={hit ? "danger" : undefined} />
          <Label x={x} y={143}>
            {name}
          </Label>
        </g>
      ))}
      <Knot x={200} y={232} r={11} tone="ring" />
      <Knot x={200} y={232} />
      <Label x={200} y={266}>
        accounting.order
      </Label>
    </>
  );
}

/** A bigger circle knows more. Same sample people as the landing. */
const PEOPLE = [
  { name: "SG", x: 60, y: 150, r: 22 },
  { name: "DC", x: 148, y: 204, r: 34 },
  { name: "MR", x: 248, y: 132, r: 18 },
  { name: "AL", x: 338, y: 176, r: 24 },
];

function Experts() {
  return (
    <>
      <MainCord />
      {PEOPLE.map(({ name, x, y, r }) => (
        <g key={name}>
          <Cord from={[x, TOP]} to={[x, y - r]} />
          <Knot x={x} y={62} r={3} tone="quiet" />
          <Knot x={x} y={84} r={3} tone="quiet" />
          <Knot x={x} y={y} r={r} tone="ring" />
          <Label x={x} y={y + 4}>
            {name}
          </Label>
        </g>
      ))}
    </>
  );
}

const FLOW = [
  { name: "checkout", x: 56, y: 92 },
  { name: "payment", x: 152, y: 128 },
  { name: "shipping", x: 248, y: 164 },
  { name: "email", x: 344, y: 200 },
];

function Flow() {
  return (
    <>
      <MainCord />
      {FLOW.map(({ name, x, y }, i) => {
        const next = FLOW[i + 1];
        return (
          <g key={name}>
            <Cord from={[x, TOP]} to={[x, 244]} />
            {next && <Cord from={[x, y]} to={[next.x, next.y]} tone="strong" />}
            <Label x={x} y={266}>
              {name}
            </Label>
          </g>
        );
      })}
      {FLOW.map(({ name, x, y }) => (
        <Knot key={name} x={x} y={y} r={6} />
      ))}
    </>
  );
}

function Ecosystem() {
  return (
    <>
      <Cord from={[70, 60]} to={[330, 60]} />
      <Cord from={[330, 60]} to={[330, 210]} />
      <Cord from={[330, 210]} to={[200, 140]} />
      <Cord from={[70, 210]} to={[200, 140]} tone="warning" />
      <Knot x={70} y={60} />
      <Knot x={330} y={60} />
      <Knot x={330} y={210} />
      <Knot x={70} y={210} tone="warning" />
      <Knot x={200} y={140} r={11} tone="ring" />
      <Knot x={200} y={140} />
      <Label x={70} y={42}>
        storefront-web
      </Label>
      <Label x={330} y={42}>
        checkout
      </Label>
      <Label x={200} y={116}>
        catalog.products
      </Label>
      <Label x={84} y={236}>
        legacy-backoffice
      </Label>
      <Label x={316} y={236}>
        product-catalog
      </Label>
    </>
  );
}

/** What a tool call looks like. The server always answers in English. */
function Mcp() {
  return (
    <>
      <rect className="box" x="16" y="32" width="368" height="216" rx="12" />
      <Cord from={[16, 64]} to={[384, 64]} />
      <text x="36" y="53">
        khipufy · mcp
      </text>
      <text x="36" y="96" className="strong">
        analyze_impact
      </text>
      <text x="36" y="118">
        accounting.order
      </text>
      <text x="36" y="158" className="strong">
        breaks
      </text>
      {["accounting", "legacy-backoffice"].map((name, i) => (
        <g key={name}>
          <Knot x={40} y={178 + i * 24} tone="danger" />
          <text x="54" y={182 + i * 24}>
            {name}
          </text>
        </g>
      ))}
    </>
  );
}

/** Precision of the first run and of the current one, from the same rows as the table of the page. */
function Accuracy({ rows }: { rows: string[][] }) {
  return rows.map(([system, ...runs], i) => (
    <g key={system} transform={`translate(20 ${22 + i * 64})`}>
      <text y="8">{system.split(" (")[0]}</text>
      {runs.map((run, j) => {
        const precision = Number.parseInt(run, 10);
        return (
          <g key={j} transform={`translate(0 ${18 + j * 14})`}>
            <rect className={j ? "bar" : "bar quiet"} width={precision * 3} height="6" rx="3" />
            <text x={precision * 3 + 8} y="7">
              {precision}%
            </text>
          </g>
        );
      })}
    </g>
  ));
}

function Security({ label }: { label: string }) {
  return (
    <>
      <MainCord />
      {[70, 135, 265, 330].map((x) => (
        <g key={x}>
          <Cord from={[x, TOP]} to={[x, 94]} />
          <Cord from={[x, 94]} to={[200, 150]} />
          <Knot x={x} y={64} />
        </g>
      ))}
      <rect className="box strong" x="130" y="150" width="140" height="88" rx="12" />
      <Label x={200} y={198}>
        {label}
      </Label>
    </>
  );
}

const KHIPU = [230, 150, 200, 110, 245, 170, 215, 130];

function Khipu() {
  return (
    <>
      <MainCord />
      {KHIPU.map((end, i) => {
        const x = 42 + i * 45;
        return (
          <g key={x}>
            <Cord from={[x, TOP]} to={[x, end]} />
            <Knot x={x} y={end} r={6} />
            {Array.from({ length: 1 + (i % 3) }, (_, k) => (
              <Knot key={k} x={x} y={end - (k + 1) * 22} r={3} tone="quiet" />
            ))}
          </g>
        );
      })}
    </>
  );
}

/** Drawing of a public page, for the menu and the top of the page. The text next to it says the same. */
export function PageArt({ name, locale }: { name: ArtName; locale: Locale }) {
  const { pages, how } = getDictionary(locale);
  const art: Record<ArtName, ReactNode> = {
    impact: <Impact />,
    experts: <Experts />,
    features: <Flow />,
    map: <Ecosystem />,
    mcp: <Mcp />,
    accuracy: <Accuracy rows={pages.accuracy.detail.rows} />,
    security: <Security label={how.visuals.readOnly} />,
    khipu: <Khipu />,
  };
  return (
    <svg className="page-art" viewBox="0 0 400 280" aria-hidden="true">
      {art[name]}
    </svg>
  );
}
