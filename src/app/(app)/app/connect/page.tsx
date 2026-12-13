import Link from "next/link";
import { redirect } from "next/navigation";
import { Setup } from "@/components/app/setup";
import { ConnectForm } from "@/components/app/setup-forms";
import { getText } from "@/i18n/request";
import { getWorkspace } from "@/lib/workspace";

const NEW_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

export default async function Page() {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const { app, common } = await getText();
  const t = app.connect;
  return (
    <Setup step={1}>
      <div>
        <h1>{t.title}</h1>
        <p className="lead">{t.lead}</p>
      </div>
      <ol className="guide">
        <li>
          {t.openBefore}{" "}
          <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">
            {t.openLink}
          </a>{" "}
          {t.openAfter}
        </li>
        <li>
          {t.permissions}
          <span className="chips">
            {t.scopes.map((scope) => (
              <span key={scope} className="chip">
                {scope}
              </span>
            ))}
          </span>
          <span className="hint">{t.permissionsHint}</span>
        </li>
        <li>{t.paste}</li>
      </ol>
      <ConnectForm text={app} generic={common.error} replacing={workspace.github !== null} />
      {workspace.github && <Link href="/app/settings">{t.cancel}</Link>}
      <p className="hint">{t.next}</p>
    </Setup>
  );
}
