"use client";

import { useOptimistic, useState } from "react";
import { setTheme } from "@/app/actions/theme";

type Theme = "dark" | "light";

type Props = {
  theme: Theme;
  labels: Record<Theme, string>;
};

/**
 * A CRT monitor that shows the theme it switches to: on with a prompt for light, off with a dot for dark.
 * The page switches at once; the icon collapses to a line and then to a dot (or the reverse) in slow motion.
 */
export function ThemeToggle({ theme, labels }: Props) {
  const [shown, setShown] = useOptimistic(theme);
  // The icon only animates after a click, never on the first paint.
  const [moved, setMoved] = useState(false);
  const next: Theme = shown === "dark" ? "light" : "dark";
  const label = labels[next];

  async function toggle(form: FormData) {
    setShown(next);
    document.documentElement.dataset.theme = next;
    try {
      await setTheme(form);
    } catch {
      document.documentElement.dataset.theme = shown;
    }
  }

  return (
    <form action={toggle}>
      <button
        className="btn icon"
        name="theme"
        value={next}
        aria-label={label}
        title={label}
        onClick={() => setMoved(true)}
      >
        <svg
          className="crt"
          viewBox="0 0 16 16"
          aria-hidden="true"
          data-screen={next === "light" ? "on" : "off"}
          data-moved={moved ? "" : undefined}
        >
          <rect className="screen" x="1.5" y="2" width="13" height="9.5" rx="2" />
          <rect x="1.5" y="2" width="13" height="9.5" rx="2" />
          <path d="M8 11.5V14.5M5.5 14.5H10.5" />
          <path className="prompt" d="M4.5 5L6.5 6.75L4.5 8.5M8 8.5H11" />
          <path className="scanline" d="M4 6.75H12" />
          <circle className="dot" cx="8" cy="6.75" r="1.1" />
        </svg>
      </button>
    </form>
  );
}
