import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/app/form";
import { RepoPicker } from "@/components/app/repo-picker";
import { Setup } from "@/components/app/setup";
import { getLocale, getText } from "@/i18n/request";
import { formatDate } from "@/lib/dates";
import { callScanApi } from "@/lib/scan-api";
import { getWorkspace } from "@/lib/workspace";

export default async function Page() {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  if (!workspace.github) redirect("/app/connect");
  const free = workspace.maxRepos - workspace.repos.length;
  if (free <= 0) redirect("/app/settings");

  const [{ app }, locale, { data, error }] = await Promise.all([
    getText(),
    getLocale(),
    callScanApi("repos"),
  ]);
  const t = app.repos;
  const added = new Set(workspace.repos.map((repo) => repo.name));
  return (
    <Setup step={2}>
      <div>
        <h1>{t.pickTitle}</h1>
        <p className="lead">{t.pickLead}</p>
      </div>
      {data ? (
        <RepoPicker
          text={t}
          max={free}
          repos={data.repos
            .filter((repo) => !added.has(repo.fullName))
            .map((repo) => ({ ...repo, pushed: formatDate(repo.pushedAt, locale) }))}
        />
      ) : (
        <>
          <Notice
            tone="danger"
            text={error === "token_invalid" ? t.errors.token_invalid : t.errors.github_unavailable}
          />
          <Link href="/app/connect" className="btn">
            {t.changeToken}
          </Link>
        </>
      )}
    </Setup>
  );
}
