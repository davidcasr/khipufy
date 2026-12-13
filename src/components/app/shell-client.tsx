"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import type { Dictionary } from "@/i18n";
import { SEARCH_ID, SECTIONS, SIDEBAR_ID, type Section } from "./sections";
import { Icon } from "./ui";

type Text = Dictionary["app"]["shell"];

const pathOf = (base: string, section: Section) => (section === "home" ? base : `${base}/${section}`);

function useSection(base: string): Section {
  const rest = usePathname().slice(base.length).split("/")[1];
  return ([...SECTIONS, "settings", "node"] as Section[]).find((s) => s === rest) ?? "home";
}

const noChange = () => () => {};
/** Apple keyboards have a command key. The server does not know, so it writes Ctrl. */
const useCommand = () =>
  useSyncExternalStore(noChange, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"), () => "Ctrl K");

export function SideLink({ base, section, text }: { base: string; section: Section; text: Text }) {
  const current = useSection(base) === section;
  const command = useCommand();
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
      {section !== "settings" && <kbd aria-hidden="true">{section === "ask" ? command : `G ${section[0].toUpperCase()}`}</kbd>}
    </Link>
  );
}

export function Crumb({ base, text }: { base: string; text: Text }) {
  const section = useSection(base);
  return <span>{(section === "settings" || section === "node" ? text[section] : text.nav[section]).toLowerCase()}</span>;
}

export function SearchKey() {
  return <kbd aria-hidden="true">{useCommand()}</kbd>;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Ctrl or ⌘ + K goes to the search, and G then a letter opens a section. */
export function Shortcuts({ base }: { base: string }) {
  const router = useRouter();
  useEffect(() => {
    let waiting = 0;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        const search = document.getElementById(SEARCH_ID);
        // Phones hide the search bar: the ask page has its own.
        if (search?.offsetParent) search.focus();
        else router.push(pathOf(base, "ask"));
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (key === "g") {
        waiting = event.timeStamp;
        return;
      }
      const section = SECTIONS.find((s) => s[0] === key && s !== "ask");
      if (section && waiting && event.timeStamp - waiting < 1000) router.push(pathOf(base, section));
      waiting = 0;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [base, router]);
  return null;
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
