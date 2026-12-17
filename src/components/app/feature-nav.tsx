"use client";

import Link from "next/link";
import { useState } from "react";
import { format, type Dictionary } from "@/i18n";
import type { FeatureItem } from "@/lib/node";

/** Side list of features, with how many services implement each one. */
export function FeatureNav({ items, selected, base, view, text }: { items: FeatureItem[]; selected: string; base: string; view: string; text: Dictionary["app"]["features"] }) {
  const [filter, setFilter] = useState("");
  const wanted = filter.trim().toLowerCase();
  const visible = items.filter((f) => `${f.name} ${f.domain ?? ""}`.toLowerCase().includes(wanted));
  const label = format(text.filter, { count: items.length });
  return (
    <nav className="card feature-nav" aria-label={text.title}>
      <input type="search" className="input" placeholder={label} aria-label={label} value={filter} onChange={(e) => setFilter(e.target.value)} />
      {visible.length === 0 && <p className="hint">{text.noMatch}</p>}
      <ul>
        {visible.map((f) => (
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
    </nav>
  );
}
