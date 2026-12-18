"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

export type SearchOption = {
  id: string;
  name: string;
  kind: string;
  group: string;
  repo: string | null;
  links: number;
};

type Text = {
  label: string;
  placeholder: string;
  empty: string;
  links: string;
  move: string;
  pick: string;
  close: string;
  keys: { move: string; pick: string; close: string; jump: string; jumpMac: string };
};

/** Shown at most, so a big graph keeps the list short: typing narrows it. */
const MAX_RESULTS = 40;

const linksOf = (text: string, count: number) =>
  text.replace("{count}", String(count));

/**
 * A combobox over the graph's nodes. It sends `node` (the id) once one is picked and `q` (the text)
 * always, so the form still works without JavaScript: the server resolves `q` to a node.
 */
const noSubscribe = () => () => {};
/** Macs show ⌘K. The server, which cannot know, renders Ctrl K. */
const onMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

export function NodeSearch({
  options,
  selected,
  query,
  text,
  shortcut = "/",
  hideLabel = false,
  onPick,
}: {
  options: SearchOption[];
  selected?: string;
  query?: string;
  text: Text;
  /** "/" alone, or Ctrl+K (⌘K on a Mac) for the search of the top bar. */
  shortcut?: "/" | "mod+k";
  hideLabel?: boolean;
  /** Called once a row is picked, for a search that goes somewhere instead of filling a form. */
  onPick?: (option: SearchOption) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const start = options.find((o) => o.id === selected);
  const [value, setValue] = useState(start?.name ?? query ?? "");
  const [picked, setPicked] = useState(start?.id ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const mac = useSyncExternalStore(noSubscribe, onMac, () => false);

  const results = useMemo(() => {
    const q = value.trim().toLowerCase();
    const hits = q
      ? options.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            o.repo?.toLowerCase().includes(q),
        )
      : options;
    // Names that start with the text first, then the most connected.
    const rank = (o: SearchOption) =>
      q && o.name.toLowerCase().startsWith(q) ? 0 : 1;
    return [...hits]
      .sort((a, b) => rank(a) - rank(b) || b.links - a.links)
      .slice(0, MAX_RESULTS);
  }, [options, value]);

  // Grouped in the order of the first hit of each kind, so the first row stays the best match.
  const groups = useMemo(() => {
    const byGroup = new Map<
      string,
      { option: SearchOption; index: number }[]
    >();
    results.forEach((option, index) =>
      byGroup.set(option.group, [
        ...(byGroup.get(option.group) ?? []),
        { option, index },
      ]),
    );
    return [...byGroup];
  }, [results]);

  // "/" focuses the search from anywhere on the page, as in most search fields; Ctrl+K works even inside a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const hit =
        shortcut === "mod+k"
          ? e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey
          : e.key === "/" &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.altKey &&
            !target.closest("input, textarea, select, [contenteditable]");
      if (!hit) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const pick = (option: SearchOption) => {
    setValue(option.name);
    setPicked(option.id);
    setOpen(false);
    onPick?.(option);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive(
        (i) => (i + step + results.length) % Math.max(results.length, 1),
      );
    } else if (e.key === "Enter" && open && results[active]) {
      // Enter picks the row; a second Enter submits the form.
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const showList = open;

  return (
    <div className="node-search">
      <label htmlFor={`${id}-input`} className={hideLabel ? "sr-only" : "label"}>
        {text.label}
      </label>
      <div className="node-search-field">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3.5 3.5" />
        </svg>
        <input
          ref={input}
          id={`${id}-input`}
          name="q"
          type="text"
          role="combobox"
          aria-expanded={showList && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showList && results[active] ? optionId(active) : undefined
          }
          autoComplete="off"
          spellCheck={false}
          placeholder={text.placeholder}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setPicked("");
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        <kbd aria-hidden="true">{shortcut === "/" ? "/" : mac ? text.keys.jumpMac : text.keys.jump}</kbd>
      </div>
      <input type="hidden" name="node" value={picked} />
      <div className="node-search-menu" hidden={!showList}>
        <ul
          id={listId}
          role="listbox"
          aria-label={text.label}
          hidden={!results.length}
        >
          {groups.map(([group, rows]) => (
            <li key={group} role="presentation">
              <p className="label" aria-hidden="true">
                {group}
              </p>
              <ul role="group" aria-label={group}>
                {rows.map(({ option, index }) => (
                  <li
                    key={option.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={option.id === picked}
                    data-active={index === active || undefined}
                    // Before blur, so the click lands while the list is still open.
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pick(option);
                    }}
                    onMouseMove={() => setActive(index)}
                  >
                    <span className="mono">{option.name}</span>
                    {option.repo && (
                      <span className="hint node-search-repo">
                        {option.repo}
                      </span>
                    )}
                    <span className="mono hint node-search-links">
                      {linksOf(text.links, option.links)}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p
          className="hint node-search-empty"
          role="status"
          hidden={results.length > 0}
        >
          {text.empty}
        </p>
        <p className="hint node-search-keys" aria-hidden="true">
          <span>
            <kbd>{text.keys.move}</kbd> {text.move}
          </span>
          <span>
            <kbd>{text.keys.pick}</kbd> {text.pick}
          </span>
          <span>
            <kbd>{text.keys.close}</kbd> {text.close}
          </span>
        </p>
      </div>
    </div>
  );
}
