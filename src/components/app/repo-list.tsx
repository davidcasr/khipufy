"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { removeRepo, rescanRepo } from "@/app/actions/workspace";
import { format, type Dictionary } from "@/i18n";
import type { Repo, RepoStatus } from "@/lib/workspace";
import { Notice } from "./form";

type Text = Dictionary["app"]["repos"];
type Row = Repo & { scanned: string };

const DOT: Record<RepoStatus, string> = {
  pending: "",
  scanning: "busy",
  ready: "success",
  failed: "danger",
};
const REFRESH_MS = 4000;

export function RepoList({ text, repos, readOnly }: { text: Text; repos: Row[]; readOnly?: boolean }) {
  const router = useRouter();
  const busy = repos.some((repo) => repo.status === "scanning");
  const [rescan, rescanAction, rescanning] = useActionState(rescanRepo, {});
  const [removal, removeAction, removing] = useActionState(removeRepo, {});
  const error = rescan.error ?? removal.error;

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [busy, router]);

  return (
    <div className="stack">
      <Notice tone="danger" text={error && text.errors[error]} />
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>{text.repo}</th>
              <th>{text.state}</th>
              <th>{text.scanned}</th>
              {!readOnly && <td />}
            </tr>
          </thead>
          <tbody aria-live="polite">
            {repos.map((repo) => (
              <tr key={repo.id}>
                <td className="mono">{repo.name}</td>
                <td>
                  <span className="status">
                    <span className={`dot ${DOT[repo.status]}`} />
                    {text.status[repo.status]}
                  </span>
                </td>
                <td className="muted mono">{repo.scanned}</td>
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
