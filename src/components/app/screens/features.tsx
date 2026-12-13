import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { getGraph } from "@/lib/graph";
import { getFeature, listFeatures } from "@/lib/node";
import { getScope } from "@/lib/scope";
import { FeatureNav } from "../feature-nav";
import { Experts, first, hrefOf, NodeChips, PageHead, summaryOf, type Query } from "../ui";

export async function FeaturesScreen({ demo, query }: { demo: boolean; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  const t = app.features;
  const { base } = scope;
  const items = listFeatures(graph);
  if (items.length === 0) return <PageHead title={t.title} lead={t.empty} />;
  const view = await getFeature(scope, first(query.node) ?? items[0].id);
  if (!view) notFound();
  const { node, domain, services, data, experts } = view;
  return (
    <div className="feature-layout">
      <FeatureNav items={items} selected={node.id} base={base} text={t} />
      <div className="stack">
        <PageHead
          title={
            <>
              <span className="label">
                {app.kinds.feature}
                {domain && ` · ${domain.name}`}
              </span>
              {node.name}
            </>
          }
          lead={summaryOf(node, locale) ?? app.common.noSummary}
        />
        <div className="with-aside">
          <section className="stack">
            <div>
              <h2>{t.how}</h2>
              <p className="muted">{t.howHint}</p>
            </div>
            <ol className="timeline">
              {services.map(({ node: service, confidence }) => (
                <li key={service.id}>
                  <p>{summaryOf(service, locale) ?? app.common.noSummary}</p>
                  <p className="hint mono">
                    <Link href={hrefOf(base, service)}>{service.name}</Link> · {app.common.confidence.toLowerCase()} {confidence.toFixed(2)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
          <aside className="stack">
            <section className="card pad">
              <h3 className="label">{t.systems}</h3>
              <NodeChips nodes={services.map((s) => s.node)} base={base} />
              <h3 className="label">{t.data}</h3>
              {data.length ? (
                <NodeChips nodes={data.map((d) => ({ ...d.node, direct: d.direct }))} base={base} />
              ) : (
                <p className="muted">{app.common.none}</p>
              )}
            </section>
            <section className="card pad">
              <h3 className="label">{t.people}</h3>
              <Experts list={experts} base={base} locale={locale} none={app.common.none} />
              <Link href={`${base}/experts?node=${node.id}`}>{app.common.expertsAll}</Link>
            </section>
            <section className="card pad">
              <h3 className="label">{t.rightTitle}</h3>
              <p className="muted">{format(t.right, { count: services.length, confidence: node.confidence.toFixed(2) })}</p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
