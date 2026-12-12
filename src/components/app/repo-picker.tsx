"use client";

import { useActionState, useState } from "react";
import { addRepos } from "@/app/actions/workspace";
import { format, type Dictionary } from "@/i18n";
import type { GithubRepo } from "@/lib/scan-api";
import { Notice, Submit } from "./form";

type Props = {
  text: Dictionary["app"]["repos"];
  repos: (GithubRepo & { pushed: string })[];
  max: number;
};

export function RepoPicker({ text, repos, max }: Props) {
  const [state, action, pending] = useActionState(addRepos, {});
  const [filter, setFilter] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const query = filter.trim().toLowerCase();
  const visible = repos.filter((repo) => repo.fullName.toLowerCase().includes(query));
  const toggle = (name: string) =>
    setChosen(chosen.includes(name) ? chosen.filter((other) => other !== name) : [...chosen, name]);

  return (
    <form action={action} className="stack">
      {/* The table can be filtered, so what is chosen travels apart from the rows on screen. */}
      {chosen.map((name) => (
        <input key={name} type="hidden" name="repo" value={name} />
      ))}
      <input
        type="search"
        className="input filter"
        placeholder={text.filter}
        aria-label={text.filter}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
      />
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>
                <span className="sr-only">{text.select}</span>
              </th>
              <th>{text.repo}</th>
              <th>{text.language}</th>
              <th>{text.lastPush}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((repo) => {
              const checked = chosen.includes(repo.fullName);
              return (
                <tr key={repo.fullName}>
                  <td>
                    <input
                      type="checkbox"
                      id={repo.fullName}
                      checked={checked}
                      disabled={!checked && chosen.length >= max}
                      onChange={() => toggle(repo.fullName)}
                    />
                  </td>
                  <td>
                    <label htmlFor={repo.fullName} className="mono">
                      {repo.fullName}
                    </label>
                  </td>
                  <td className="muted">{repo.language}</td>
                  <td className="muted mono">{repo.pushed}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && <p className="empty">{text.none}</p>}
      </div>
      <Notice tone="danger" text={state.error && text.errors[state.error]} />
      <div className="split">
        <p aria-live="polite">{format(text.selected, { count: chosen.length, max })}</p>
        <Submit
          pending={pending}
          disabled={chosen.length === 0}
          label={text.submit}
          pendingLabel={text.pending}
        />
      </div>
    </form>
  );
}
