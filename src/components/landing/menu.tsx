"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";

type Item = { href: string; name: string; hint: string; art: ReactNode; current: boolean };
export type MenuGroup = { name: string; items: Item[] } | { name: string; href: string; current: boolean };
type Props = { groups: MenuGroup[]; text: { open: string; close: string }; children: ReactNode };

/** The width where landing.css unfolds the menu into a bar. */
const WIDE = "(min-width:1001px)";
/** Time to cross the gap between a tab and its panel before it closes. */
const LEAVE_MS = 200;

/** Only a mouse can hover: touch and keyboard open the panels with a press. */
const hovers = (pointerType: string) => pointerType === "mouse" && matchMedia(WIDE).matches;

/** A bar with panels on wide screens, and one folded list on narrow ones. */
export function Menu({ groups, text, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [unfolded, setUnfolded] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const active = unfolded || open !== null;

  const show = (group: number | null) => {
    clearTimeout(leaving.current);
    setOpen(group);
    setShown(0);
  };
  const close = () => {
    clearTimeout(leaving.current);
    setUnfolded(false);
    setOpen(null);
  };

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    const leave = ({ target }: Event) => {
      if (target instanceof Node && !root.current?.contains(target)) close();
    };
    addEventListener("pointerdown", leave, { signal });
    addEventListener("focusin", leave, { signal });
    addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        const control = matchMedia(WIDE).matches ? ".menu-tab[aria-expanded=true]" : ".menu-fold";
        root.current?.querySelector<HTMLElement>(control)?.focus();
        close();
      },
      { signal },
    );
    return () => controller.abort();
  }, [active]);

  useEffect(() => () => clearTimeout(leaving.current), []);

  const enter = (event: PointerEvent, group: number) => {
    if (!hovers(event.pointerType)) return;
    clearTimeout(leaving.current);
    if (open !== group) show(group);
  };
  const leave = (event: PointerEvent) => {
    if (!hovers(event.pointerType)) return;
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setOpen(null), LEAVE_MS);
  };
  // The mouse already opened the panel, so its click must not close it.
  const press = (event: MouseEvent, group: number) => {
    const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
    show(open === group && !hovers(pointerType) ? null : group);
  };

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        className="menu-fold"
        aria-label={unfolded ? text.close : text.open}
        aria-expanded={unfolded}
        aria-controls="menu"
        onClick={() => (unfolded ? close() : setUnfolded(true))}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={unfolded ? "M3 3l10 10M13 3 3 13" : "M2 4h12M2 8h12M2 12h12"} />
        </svg>
      </button>
      <div className={unfolded ? "menu-list unfolded" : "menu-list"} id="menu">
        {groups.map((group, i) =>
          "href" in group ? (
            <a key={group.name} className="menu-tab" href={group.href} aria-current={group.current ? "page" : undefined}>
              {group.name}
            </a>
          ) : (
            <div key={group.name} onPointerEnter={(event) => enter(event, i)} onPointerLeave={leave}>
              <button
                type="button"
                className="menu-tab"
                aria-expanded={open === i}
                aria-controls={`menu-${i}`}
                onClick={(event) => press(event, i)}
              >
                {group.name}
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" />
                </svg>
              </button>
              <div className="menu-panel" id={`menu-${i}`} hidden={open !== i}>
                <ul>
                  {group.items.map((item, j) => (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        className={j === shown ? "shown" : undefined}
                        aria-current={item.current ? "page" : undefined}
                        onPointerEnter={() => setShown(j)}
                        onFocus={() => setShown(j)}
                        onClick={close}
                      >
                        <b>{item.name}</b>
                        <span>{item.hint}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <div className="menu-art">{open === i && group.items[shown]?.art}</div>
              </div>
            </div>
          ),
        )}
        <div className="menu-acts">{children}</div>
      </div>
    </div>
  );
}
