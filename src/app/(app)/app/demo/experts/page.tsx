import type { Metadata } from "next";
import { ExpertsView } from "@/components/app/experts-view";
import { Header } from "@/components/app/header";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { getLocale, getText } from "@/i18n/request";
import { publicClient } from "@/lib/backend";
import { getDemoWorkspaceId, getExpertTargets, getExperts, getKnowledgeRisk, isNodeId } from "@/lib/graph";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.experts.metaTitle, description: app.experts.lead };
}

/** Open to anyone: the people of the demo are pseudonyms. */
export default async function Page({ searchParams }: { searchParams: Promise<{ node?: string | string[] }> }) {
  const client = publicClient();
  const { node } = await searchParams;
  const [{ app }, locale, workspaceId] = await Promise.all([getText(), getLocale(), getDemoWorkspaceId(client)]);
  const [targets, risk] = await Promise.all([getExpertTargets(client, workspaceId), getKnowledgeRisk(client, workspaceId)]);
  const selected = isNodeId(node) ? targets.find((t) => t.id === node) : undefined;
  const experts = selected ? await getExperts(client, selected.id) : [];
  return (
    <div className="page">
      <Header>
        <a className="btn" href={locale === "es" ? "/es#join" : "/#join"}>
          {app.demo.signUp}
        </a>
      </Header>
      <main className="board">
        <div className="stack">
          <WorkspaceNav base="/app/demo" current="experts" text={app.nav} />
          <p className="label">{app.demo.badge}</p>
          <h1>{app.experts.title}</h1>
          <p className="lead">{app.experts.lead}</p>
        </div>
        <ExpertsView targets={targets} selected={selected} experts={experts} risk={risk} text={app.experts} locale={locale} />
      </main>
    </div>
  );
}
