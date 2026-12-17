"use client";

import { useState, useSyncExternalStore } from "react";
import { CrtIcon } from "@/components/crt-icon";
import { PREFERENCE, THEME } from "@/lib/cookies";

type Theme = "dark" | "light";
type Props = { labels: Record<Theme, string> };

const root = () => document.documentElement;
const current = (): Theme => (root().dataset.theme === "light" ? "light" : "dark");

function subscribe(update: () => void) {
  const watch = new MutationObserver(update);
  watch.observe(root(), { attributes: true, attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
}

/**
 * The app's CRT theme button for the public site. The site is static, so a script in the document
 * applies the saved choice before paint and this button only flips `data-theme` and saves the same
 * cookie as the app, which keeps the choice across pages, reloads and the app.
 */
export function ThemeSwitch({ labels }: Props) {
  // Dark until hydrated: the static HTML cannot know the visitor's choice; the icon follows the CSS.
  const theme = useSyncExternalStore(subscribe, current, () => "dark" as const);
  const [moved, setMoved] = useState(false);
  const next: Theme = theme === "dark" ? "light" : "dark";

  function toggle() {
    setMoved(true);
    root().dataset.theme = next;
    document.cookie = `${THEME}=${next}; path=${PREFERENCE.path}; max-age=${PREFERENCE.maxAge}; samesite=${PREFERENCE.sameSite}`;
  }

  return (
    <button type="button" className="btn icon" aria-label={labels[next]} title={labels[next]} onClick={toggle}>
      <CrtIcon moved={moved} />
    </button>
  );
}
