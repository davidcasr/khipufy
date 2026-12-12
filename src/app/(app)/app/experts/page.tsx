import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExpertsView } from "@/components/app/experts-view";
import { Header } from "@/components/app/header";
import { SignOut } from "@/components/app/setup";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { getLocale, getText } from "@/i18n/request";
import { userClient } from "@/lib/backend";
import { getExpertTargets, getExperts, getKnowledgeRisk, isNodeId } from "@/lib/graph";
import { getWorkspace } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.experts.metaTitle };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ node?: string | string[] }> }) {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/app/new");
  const client = await userClient();
  if (!client) redirect("/sign-in");
  const { node } = await searchParams;
  const [{ app }, locale, targets, risk] = await Promise.all([
    getText(),
    getLocale(),
    getExpertTargets(client, workspace.id),
    getKnowledgeRisk(client, workspace.id),
  ]);
  const selected = isNodeId(node) ? targets.find((t) => t.id === node) : undefined;
  const experts = selected ? await getExperts(client, selected.id) : [];
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <main className="board">
        <div className="stack">
          <WorkspaceNav base="/app" current="experts" text={app.nav} />
          <h1>{app.experts.title}</h1>
          <p className="lead">{app.experts.lead}</p>
        </div>
        <ExpertsView targets={targets} selected={selected} experts={experts} risk={risk} text={app.experts} locale={locale} />
      </main>
    </div>
  );
}
