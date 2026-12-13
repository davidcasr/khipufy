import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/app/header";
import { readInsight } from "@/components/app/screens/home";
import { SignOut } from "@/components/app/setup";
import { CordDrawing, hrefOf } from "@/components/app/ui";
import { format } from "@/i18n";
import { getText } from "@/i18n/request";
import { getGraph } from "@/lib/graph";
import { getInsights } from "@/lib/insights";
import { getScope } from "@/lib/scope";

export async function generateMetadata(): Promise<Metadata> {
  const { app } = await getText();
  return { title: app.insight.metaTitle };
}

/** The first thing worth telling after a scan: what a new workspace sees before its map. */
export default async function Page() {
  const scope = await getScope(false);
  const [{ app }, graph, insights] = await Promise.all([getText(), getGraph(scope), getInsights(scope)]);
  if (graph.nodes.size === 0) redirect("/app");
  const t = app.insight;
  const main = insights.find((i) => i.type === "direct") ?? insights.find((i) => i.type === "risk") ?? insights.find((i) => i.type === "hub");
  const others = insights.filter((i) => i !== main).slice(0, 3);
  const count = (kind: string) => [...graph.nodes.values()].filter((n) => n.kind === kind).length;

  let title = t.plain;
  let text = format(t.plainText, { services: count("service"), tables: count("table"), features: count("feature") });
  if (main?.type === "direct") {
    title = main.count === 1 ? format(t.directOne, { service: main.detail, name: main.name }) : format(t.direct, main);
    text = t.directText;
  } else if (main?.type === "risk") [title, text] = [format(t.risk, main), t.riskText];
  else if (main?.type === "hub") [title, text] = [format(t.hub, main), t.hubText];

  const direct = main?.type === "direct" ? (graph.around.get(main.id) ?? []).filter((e) => e.direct) : [];
  const services = new Map(direct.map((e) => [e.src, e]));
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <main className="insight-page">
        <p className="label">
          {t.eyebrow} · {format(t.mapped, { count: scope.repos.filter((r) => r.status === "ready").length })}
        </p>
        <h1>{title}</h1>
        <p className="lead">{text}</p>
        {main?.type === "direct" && (
          <CordDrawing
            name={main.name}
            label={title}
            tone="warning"
            cords={[...services.values()].map((e) => {
              const node = graph.nodes.get(e.src)!;
              return {
                id: e.src, name: node.name, href: hrefOf("/app", node), tone: "warning", confidence: e.confidence,
                note: `${app.relations.out[e.kind]} · ${e.confidence.toFixed(2)}`,
              };
            })}
          />
        )}
        <div className="panel-actions">
          <Link href="/app/map" className="btn primary">
            {t.map}
          </Link>
          {main && "id" in main && (
            <Link href={`/app/impact?change=modify&node=${main.id}`} className="btn">
              {format(t.impact, { name: main.name })}
            </Link>
          )}
        </div>
        {others.length > 0 && (
          <section className="stack">
            <h2>{t.also}</h2>
            <ul className="cases">
              {others.map((insight) => {
                const { title: name, detail, dot, href } = readInsight(insight, app, "/app");
                return (
                  <li key={name}>
                    <Link href={href} className="card case">
                      <span className="status title">
                        <span className={`dot ${dot}`} />
                        {name}
                      </span>
                      <span className="muted">{detail}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
