"use client";

import { useOptimistic, useState } from "react";
import { setTheme } from "@/app/actions/theme";
import { CrtIcon } from "@/components/crt-icon";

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
        <CrtIcon moved={moved} />
      </button>
    </form>
  );
}
