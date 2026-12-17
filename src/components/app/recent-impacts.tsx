"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { RISK_DOT, type Risk } from "./risk";

export type RecentImpact = {
  node: string;
  name: string;
  change: string;
  risk: Risk;
  at: number;
};

const MAX = 5;

/** Kept in this browser only, one list per workspace or demo: nothing about it goes to the server. */
const keyOf = (base: string) => `khipufy:impact:${base}`;

function raw(base: string) {
  try {
    return localStorage.getItem(keyOf(base)) ?? "[]";
  } catch {
    return "[]";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANGES = ["rename", "remove", "modify"];

/** Anything could be in storage: keep only entries that make a valid link. */
const isValid = (r: unknown): r is RecentImpact => {
  const e = r as Partial<RecentImpact> | null;
  return (
    typeof e?.node === "string" &&
    UUID.test(e.node) &&
    typeof e.name === "string" &&
    typeof e.change === "string" &&
    CHANGES.includes(e.change) &&
    typeof e.risk === "string" &&
    e.risk in RISK_DOT &&
    typeof e.at === "number"
  );
};

function parse(text: string): RecentImpact[] {
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.filter(isValid).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Records the analysis on screen, newest first, without repeating a node and change. */
export function RememberImpact({
  base,
  entry,
}: {
  base: string;
  entry: Omit<RecentImpact, "at">;
}) {
  const { node, name, change, risk } = entry;
  useEffect(() => {
    const rest = parse(raw(base)).filter(
      (r) => !(r.node === node && r.change === change),
    );
    try {
      localStorage.setItem(
        keyOf(base),
        JSON.stringify(
          [{ node, name, change, risk, at: Date.now() }, ...rest].slice(0, MAX),
        ),
      );
    } catch {
      // Private mode or a full storage: the list is a convenience.
    }
  }, [base, node, name, change, risk]);
  return null;
}

/** Another tab can add one: listen to its changes too. */
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

type Text = {
  title: string;
  changes: Record<string, string>;
  risk: Record<Risk, string>;
};

export function RecentImpacts({
  base,
  locale,
  text,
}: {
  base: string;
  locale: string;
  text: Text;
}) {
  // The server has no access to it: it renders nothing, and the browser fills it in after hydration.
  const stored = useSyncExternalStore(
    subscribe,
    () => raw(base),
    () => "[]",
  );
  const list = useMemo(() => parse(stored), [stored]);
  if (!list.length) return null;
  const day = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
  });
  return (
    <section className="card pad suggest">
      <h2 className="label">{text.title}</h2>
      <ul>
        {list.map((r) => (
          <li key={`${r.node}-${r.change}`}>
            <Link href={`${base}/impact?node=${r.node}&change=${r.change}`}>
              <span className={`dot ${RISK_DOT[r.risk]}`} />
              <span>
                {text.changes[r.change]} <span className="mono">{r.name}</span>
              </span>
              <span className="hint">
                {text.risk[r.risk]} · {day.format(r.at)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
