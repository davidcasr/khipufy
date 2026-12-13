"use client";

import { useActionState } from "react";
import { removeRepo, rescanRepo } from "@/app/actions/workspace";
import { format, type Dictionary } from "@/i18n";
import type { Repo, RepoStatus } from "@/lib/workspace";
import { Notice } from "./form";

type Text = Dictionary["app"]["repos"];
type Row = Repo & {
  scanned: string;
  links: number;
  /** Null for visitors. */
  cost: string | null;
};
type Columns = { branch: string; links: string; cost: string; actions: string };
type Props = { text: Text; columns: Columns; repos: Row[]; readOnly?: boolean };

const DOT: Record<RepoStatus, string> = {
  pending: "",
  scanning: "busy",
  ready: "success",
  failed: "danger",
};

/** The frame of the workspace reads the page again while a repo is being scanned. */
export function RepoList({ text, columns, repos, readOnly }: Props) {
  const [rescan, rescanAction, rescanning] = useActionState(rescanRepo, {});
  const [removal, removeAction, removing] = useActionState(removeRepo, {});
  const error = rescan.error ?? removal.error;

  return (
    <div className="stack">
      <Notice tone="danger" text={error && text.errors[error]} />
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>{text.repo}</th>
              <th>{columns.branch}</th>
              <th>{text.scanned}</th>
              <th>{text.state}</th>
              <th>{columns.links}</th>
              {!readOnly && <th>{columns.cost}</th>}
              {!readOnly && (
                <th>
                  <span className="sr-only">{columns.actions}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody aria-live="polite">
            {repos.map((repo) => (
              <tr key={repo.id}>
                <td className="mono">{repo.name}</td>
                <td className="muted mono">{repo.branch}</td>
                <td className="muted mono">{repo.scanned}</td>
                <td>
                  <span className="status">
                    <span className={`dot ${DOT[repo.status]}`} />
                    {text.status[repo.status]}
                  </span>
                </td>
                <td className="mono">{repo.links}</td>
                {!readOnly && <td className="mono">{repo.cost}</td>}
                {!readOnly && (
                  <td>
                    <div className="row-actions">
                      <form action={rescanAction}>
                        <input type="hidden" name="id" value={repo.id} />
                        <button className="btn small" disabled={rescanning || repo.status === "scanning"}>
                          {text.rescan}
                          <span className="sr-only"> {repo.name}</span>
                        </button>
                      </form>
                      <form
                        action={removeAction}
                        onSubmit={(event) => {
                          if (!confirm(format(text.removeConfirm, { repo: repo.name }))) event.preventDefault();
                        }}
                      >
                        <input type="hidden" name="id" value={repo.id} />
                        <button className="btn small" disabled={removing}>
                          {text.remove}
                          <span className="sr-only"> {repo.name}</span>
                        </button>
                      </form>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
