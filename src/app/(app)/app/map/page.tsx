import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EcosystemMapView } from "@/components/app/ecosystem-map";
import { Header } from "@/components/app/header";
import { SignOut } from "@/components/app/setup";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { getLocale, getText } from "@/i18n/request";
import { userClient } from "@/lib/backend";
import { getMap } from "@/lib/graph";
import { getWorkspace } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.map.metaTitle };
}

export default async function Page() {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const [{ app }, locale, map] = await Promise.all([getText(), getLocale(), getMap(client, workspace.id)]);
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <main className="board">
        <div className="stack">
          <WorkspaceNav base="/app" current="map" text={app.nav} />
          <h1>{app.map.title}</h1>
          <p className="lead">{app.map.lead}</p>
        </div>
        <EcosystemMapView map={map} text={app.map} locale={locale} expertsBase="/app/experts" />
      </main>
    </div>
  );
}
