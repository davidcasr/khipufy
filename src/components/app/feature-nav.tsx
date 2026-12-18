"use client";

import Link from "next/link";
import { useState } from "react";
import { format, type Dictionary } from "@/i18n";
import type { FeatureItem } from "@/lib/node";

/** Side list of features grouped by domain, with how many services implement each one. */
export function FeatureNav({ items, selected, base, view, text }: { items: FeatureItem[]; selected: string; base: string; view: string; text: Dictionary["app"]["features"] }) {
  const [filter, setFilter] = useState("");
  const wanted = filter.trim().toLowerCase();
  const visible = items.filter((f) => `${f.name} ${f.domain ?? ""}`.toLowerCase().includes(wanted));
  const label = format(text.filter, { count: items.length });
  const groups = new Map<string, FeatureItem[]>();
  for (const f of visible) {
    const key = f.domain ?? "";
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  // Named domains first, by size; features without one go last.
  const ordered = [...groups].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y.length - x.length || a.localeCompare(b));
  return (
    <nav className="card feature-nav" aria-label={text.title}>
      <input type="search" className="input" placeholder={label} aria-label={label} value={filter} onChange={(e) => setFilter(e.target.value)} />
      {visible.length === 0 && <p className="hint">{text.noMatch}</p>}
      <div className="feature-groups">
        {ordered.map(([domain, features]) => (
          <section key={domain || "-"} aria-label={domain || text.noDomain}>
            {groups.size > 1 && <h3 className="label">{domain || text.noDomain}</h3>}
            <ul>
              {features.map((f) => (
                <li key={f.id}>
                  <Link href={`${base}/features?view=${view}&node=${f.id}`} className="side-link" aria-current={f.id === selected ? "page" : undefined} scroll={false}>
                    <span>{f.name}</span>
                    <span className="hint mono" aria-label={format(f.services === 1 ? text.servicesCount.one : text.servicesCount.many, { count: f.services })}>
                      {f.services}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
