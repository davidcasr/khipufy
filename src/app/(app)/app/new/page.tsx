import { redirect } from "next/navigation";
import { Setup } from "@/components/app/setup";
import { WorkspaceForm } from "@/components/app/setup-forms";
import { getLocale, getText } from "@/i18n/request";
import { getWorkspace } from "@/lib/workspace";

export default async function Page() {
  if (await getWorkspace()) redirect("/app");
  const { app, common } = await getText();
  return (
    <Setup step={0}>
      <div>
        <h1>{app.workspace.title}</h1>
        <p className="lead">{app.workspace.lead}</p>
      </div>
      <WorkspaceForm text={app} generic={common.error} locale={await getLocale()} />
    </Setup>
  );
}
