"use client";

import { Fragment, type ReactNode } from "react";
import { seeded, useSize } from "./use-size";

type Size = { width: number; height: number };

/** Faint circuit traces behind the hero. */
export function Circuit() {
  const [ref, size] = useSize<SVGSVGElement>();
  return (
    <svg className="circ" ref={ref} aria-hidden="true">
      {size && <Traces {...size} />}
    </svg>
  );
}

function Traces({ width, height }: Size) {
  const random = seeded(29);
  const center = width / 2;
  const gap = Math.min(width * 0.36, 520);
  const traces = Array.from({ length: Math.max(8, Math.round(height / 52)) }, (_, i) => {
    const left = i % 2 === 0;
    const y0 = 40 + random() * (height - 120);
    const x1 = left ? width * (0.06 + random() * 0.14) : width * (0.8 + random() * 0.14);
    const y1 = height * (0.14 + random() * 0.6);
    const x2 = left ? center - gap + random() * 60 : center + gap - random() * 60;
    const pulse = i % 3 === 0 && { duration: 4 + random() * 3, delay: random() * 6 };
    return { d: `M${left ? 0 : width} ${y0} H ${x1} V ${y1} H ${x2}`, x1, x2, y0, y1, pulse };
  });
  return (
    <>
      <defs>
        <radialGradient id="cg" cx="50%" cy="40%" r="62%">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset=".38" stopColor="white" stopOpacity=".15" />
          <stop offset=".62" stopColor="white" stopOpacity=".9" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cv" x1="0" y1="0" x2="0" y2="1">
          <stop offset=".6" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="cm">
          <rect width={width} height={height} fill="url(#cg)" />
        </mask>
        <mask id="cm2">
          <rect width={width} height={height} fill="url(#cv)" />
        </mask>
      </defs>
      <g mask="url(#cm2)">
        <g mask="url(#cm)">
          {traces.map(({ d, x1, x2, y0, y1, pulse }) => (
            <Fragment key={d}>
              <path className="tr" d={d} />
              <circle className="vx" cx={x1} cy={y0} r="2" />
              <circle className="vx" cx={x1} cy={y1} r="2" />
              <circle className="nd" cx={x2} cy={y1} r="3.2" />
              {pulse && (
                <path
                  className="pulse"
                  pathLength="1"
                  d={d}
                  style={{
                    animationDuration: `${pulse.duration.toFixed(1)}s`,
                    animationDelay: `-${pulse.delay.toFixed(1)}s`,
                  }}
                />
              )}
            </Fragment>
          ))}
        </g>
      </g>
    </>
  );
}

/** Small ecosystem map in the use cases grid. */
export function EcosystemMap() {
  const [ref, size] = useSize<SVGSVGElement>();
  return (
    <svg ref={ref} aria-hidden="true">
      {size && <Nodes {...size} />}
    </svg>
  );
}

function Nodes({ width, height }: Size) {
  const random = seeded(7);
  const nodes = Array.from({ length: 22 }, (_, i) => ({
    x: 16 + random() * (width - 32),
    y: 16 + random() * (height - 32),
    service: i % 7 === 0,
  }));
  const at = (i: number) => nodes[i % nodes.length];
  return (
    <>
      {nodes.map((node, i) => (
        <Fragment key={i}>
          <line x1={node.x} y1={node.y} x2={at(i * 5 + 3).x} y2={at(i * 5 + 3).y} stroke="var(--border-strong)" />
          {i % 4 === 0 && (
            <line
              x1={node.x}
              y1={node.y}
              x2={at(i + 1).x}
              y2={at(i + 1).y}
              stroke="var(--danger)"
              strokeDasharray="3 4"
              opacity=".7"
            />
          )}
        </Fragment>
      ))}
      {nodes.map((node, i) =>
        node.service ? (
          <rect key={i} x={node.x - 7} y={node.y - 7} width="14" height="14" rx="3" fill="var(--text)" />
        ) : (
          <circle key={i} cx={node.x} cy={node.y} r="5" fill="var(--bg)" stroke="var(--text)" strokeWidth="1.5" />
        ),
      )}
    </>
  );
}

/** Cords that branch like a git history, next to the story of the name. */
export function StoryArt() {
  const [ref, size] = useSize<HTMLDivElement>();
  return (
    <div className="storyart" ref={ref}>
      <svg aria-hidden="true">{size && <Branches {...size} />}</svg>
    </div>
  );
}

const BRANCHES = ["merge", "merge", "open", "long", "nested", "cross", "multi"] as const;

function Branches({ width, height }: Size) {
  const random = seeded(7);
  const narrow = width < 500;
  const top = narrow ? 40 : 64;
  const left = narrow ? 20 : width * 0.08;
  const count = Math.max(7, Math.round((width - left) / (narrow ? 44 : 56)));
  const step = (width - left - 24) / (count - 1);
  const offset = Math.min(step * 0.3, 18);
  const reach = height - top;
  const items: ReactNode[] = [];
  const add = (node: (key: number) => ReactNode) => items.push(node(items.length));

  for (let i = 0; i < count; i++) {
    const x = left + i * step;
    const bright = random() < 0.16;
    const stroke = bright ? "var(--text)" : "var(--edge)";
    const strokeWidth = bright ? 2 : 1.5;
    const ring = bright ? "var(--text)" : "var(--text-muted)";
    const line = (d: string) =>
      add((key) => (
        <path key={key} d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      ));
    const commit = (cx: number, cy: number, r = 3.2) =>
      add((key) => <circle key={key} cx={cx} cy={cy} r={r} fill="var(--bg)" stroke={ring} strokeWidth="1.5" />);
    const merge = (cx: number, cy: number, r = 4) =>
      add((key) => <circle key={key} cx={cx} cy={cy} r={r} fill={ring} />);
    const commits = (cx: number, from: number, to: number) => {
      for (let q = 1; q <= 3; q++) commit(cx, from + ((to - from) * q) / 4);
    };

    line(`M${x} ${top} V ${height}`);
    const branches = Math.floor(random() * 3);
    for (let j = 0; j < branches; j++) {
      const y = top + reach * (0.1 + j * 0.3 + random() * 0.06);
      const side = random() < 0.5 ? -1 : 1;
      const dx = side * offset;
      const length = reach * (0.1 + random() * 0.12);
      const end = y + length;
      const bx = x + dx;
      let type = BRANCHES[Math.floor(random() * BRANCHES.length)];
      if (type === "cross" && (i + side < 0 || i + side >= count)) type = "merge";
      if (type === "merge") {
        line(`M${x} ${y} H ${bx} V ${end} H ${x}`);
        commit(bx, y + length * 0.5);
        merge(x, end);
      } else if (type === "open") {
        line(`M${x} ${y} H ${bx} V ${end}`);
        commit(bx, y + length * 0.5);
        merge(bx, end, 2);
      } else if (type === "long") {
        line(`M${x} ${y} H ${bx} V ${height}`);
        commits(bx, y, Math.min(height, y + reach * 0.5));
      } else if (type === "multi") {
        const last = y + length * 1.6;
        line(`M${x} ${y} H ${bx} V ${last} H ${x}`);
        commits(bx, y, last);
        merge(x, last);
      } else if (type === "nested") {
        const last = y + length * 1.7;
        const inner = bx + dx * 0.9;
        const from = y + length * 0.45;
        const to = from + length * 0.6;
        line(`M${x} ${y} H ${bx} V ${last} H ${x}`);
        line(`M${bx} ${from} H ${inner} V ${to} H ${bx}`);
        commit(inner, (from + to) / 2, 2.8);
        merge(bx, to, 3);
        commit(bx, y + length * 1.3);
        merge(x, last);
      } else {
        const middle = x + side * step * 0.5;
        line(`M${x} ${y} H ${middle} V ${end} H ${x + side * step}`);
        commit(middle, y + length * 0.5);
        merge(x + side * step, end);
      }
      commit(x, y, 4);
    }
    if (random() >= 0.5) commit(x, top + reach * (0.2 + random() * 0.6), 3);
  }

  return (
    <>
      <defs>
        <linearGradient id="by" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" />
          <stop offset=".55" stopColor="white" stopOpacity=".55" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="bx" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset={narrow ? 0 : 0.22} stopColor="white" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <mask id="bmy">
          <rect width={width} height={height} fill="url(#by)" />
        </mask>
        <mask id="bmx">
          <rect x={left - 48} width={width - left + 48} height={height} fill="url(#bx)" />
        </mask>
      </defs>
      <g mask="url(#bmx)">
        <g mask="url(#bmy)">
          <line
            x1={left - 48}
            y1={top}
            x2={width + 10}
            y2={top}
            stroke="var(--text)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {items}
        </g>
      </g>
    </>
  );
}
