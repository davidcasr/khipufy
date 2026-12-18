"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Dictionary } from "@/i18n";
import { SECTIONS, SIDEBAR_ID, type Section } from "./sections";
import Form from "next/form";
import { NodeSearch, type SearchOption } from "./node-search";
import { hrefOf, Icon } from "./ui";

type Text = Dictionary["app"]["shell"];

const pathOf = (base: string, section: Section) => (section === "home" ? base : `${base}/${section}`);

function useSection(base: string): Section {
  const rest = usePathname().slice(base.length).split("/")[1];
  return ([...SECTIONS, "settings", "node"] as Section[]).find((s) => s === rest) ?? "home";
}

export function SideLink({ base, section, text }: { base: string; section: Section; text: Text }) {
  const current = useSection(base) === section;
  return (
    <Link
      href={pathOf(base, section)}
      className="side-link"
      aria-current={current ? "page" : undefined}
      // On phones the menu is a popover, and it stays open when only the page changes.
      onClick={() => {
        const menu = document.getElementById(SIDEBAR_ID);
        if (menu?.matches(":popover-open")) menu.hidePopover();
      }}
    >
      <Icon name={section === "node" ? "map" : section} />
      <span>{section === "settings" || section === "node" ? text[section] : text.nav[section]}</span>
    </Link>
  );
}

export function Crumb({ base, text }: { base: string; text: Text }) {
  const section = useSection(base);
  return <span>{(section === "settings" || section === "node" ? text[section] : text.nav[section]).toLowerCase()}</span>;
}

const REFRESH_MS = 4000;

/** Reads the page again while something is being scanned. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

type JumpText = React.ComponentProps<typeof NodeSearch>["text"];

/**
 * Search of the top bar: goes straight to a service, table or feature. Questions have their own screen.
 * Without JavaScript the typed text goes to Ask, which finds what it names.
 */
export function JumpTo({ base, options, text }: { base: string; options: SearchOption[]; text: JumpText }) {
  const router = useRouter();
  return (
    <Form action={`${base}/ask`} className="jump" role="search">
      <NodeSearch
        options={options}
        text={text}
        shortcut="mod+k"
        hideLabel
        onPick={(option) => router.push(hrefOf(base, { id: option.id, kind: option.kind as Parameters<typeof hrefOf>[1]["kind"] }))}
      />
    </Form>
  );
}
