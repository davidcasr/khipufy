import type { Metadata } from "next";
import { EcosystemMapView } from "@/components/app/ecosystem-map";
import { Header } from "@/components/app/header";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { getLocale, getText } from "@/i18n/request";
import { publicClient } from "@/lib/backend";
import { getDemoWorkspaceId, getMap } from "@/lib/graph";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.map.metaTitle, description: app.map.lead };
}

/** Open to anyone: row level security lets visitors read the demo workspace and nothing else. */
export default async function Page() {
  const client = publicClient();
  const [{ app }, locale, workspaceId] = await Promise.all([getText(), getLocale(), getDemoWorkspaceId(client)]);
  const map = await getMap(client, workspaceId);
  return (
    <div className="page">
      <Header>
        <a className="btn" href={locale === "es" ? "/es#join" : "/#join"}>
          {app.demo.signUp}
        </a>
      </Header>
      <main className="board">
        <div className="stack">
          <WorkspaceNav base="/app/demo" current="map" text={app.nav} />
          <p className="label">{app.demo.badge}</p>
          <h1>{app.map.title}</h1>
          <p className="lead">{app.map.lead}</p>
        </div>
        <EcosystemMapView map={map} text={app.map} locale={locale} expertsBase="/app/demo/experts" />
      </main>
    </div>
  );
}
