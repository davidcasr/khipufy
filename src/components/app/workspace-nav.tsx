import Link from "next/link";
import type { Dictionary } from "@/i18n";

type Section = "overview" | "map" | "experts";

/** Tabs of a workspace. `base` is /app for the signed-in workspace and /app/demo for the demo. */
export function WorkspaceNav({ base, current, text }: { base: string; current: Section; text: Dictionary["app"]["nav"] }) {
  const sections: [Section, string][] = [
    ["overview", base],
    ["map", `${base}/map`],
    ["experts", `${base}/experts`],
  ];
  return (
    <nav className="tabs" aria-label={text.label}>
      {sections.map(([section, href]) => (
        <Link key={section} href={href} aria-current={section === current ? "page" : undefined}>
          {text[section]}
        </Link>
      ))}
    </nav>
  );
}
