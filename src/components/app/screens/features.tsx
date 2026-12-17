import Link from "next/link";
import { notFound } from "next/navigation";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import type { Demo } from "@/lib/demos";
import { getGraph } from "@/lib/graph";
import { exampleNodes } from "@/lib/ask";
import { getFeature, listFeatures, type FeatureView } from "@/lib/node";
import { getKnowledgeRisk, type Risk } from "@/lib/people";
import { getScope } from "@/lib/scope";
import { FeatureNav } from "../feature-nav";
import { basisText, Experts, first, hrefOf, NodeChips, PageHead, summaryOf, type Query } from "../ui";

const VIEWS = ["developer", "product"] as const;
type Props = { view: FeatureView; app: Dictionary["app"]; locale: Locale; base: string };

function People({ view, app, locale, base, title }: Props & { title: string }) {
  return (
    <section className="card pad">
      <h3 className="label">{title}</h3>
      <Experts list={view.experts} base={base} locale={locale} none={app.common.none} />
      <Link href={`${base}/experts?node=${view.node.id}`}>{app.common.expertsAll}</Link>
    </section>
  );
}

function Sureness({ view, app }: Pick<Props, "view" | "app">) {
  const t = app.features;
  return (
    <section className="card pad">
      <h3 className="label">{t.rightTitle}</h3>
      <p className="muted">{format(t.right, { count: view.services.length, confidence: view.node.confidence.toFixed(2) })}</p>
    </section>
  );
}

/** The services behind it, what they store and who wrote them. */
function DeveloperView(props: Props) {
  const { view, app, locale, base } = props;
  const t = app.features;
  const { services, data } = view;
  return (
    <div className="with-aside">
      <section className="stack">
        <div>
          <h2>{t.how}</h2>
          <p className="muted">{t.howHint}</p>
        </div>
        <ol className="timeline">
          {services.map(({ node: service, confidence, basis }) => (
            <li key={service.id}>
              <p>{summaryOf(service, locale) ?? app.common.noSummary}</p>
              <p className="hint mono">
                <Link href={hrefOf(base, service)}>{service.name}</Link> · {app.common.confidence.toLowerCase()} {confidence.toFixed(2)}
              </p>
              <p className="hint">{basisText(basis, app.evidence, locale)}</p>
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
        <People {...props} title={t.people} />
        <Sureness view={view} app={app} />
      </aside>
    </div>
  );
}

/** For product, QA and support: rules, what changes with it and who to ask, without names of services. */
function ProductView({ risk, ...props }: Props & { risk?: Risk }) {
  const { view, app, locale, base } = props;
  const t = app.features.product;
  const rules = (view.node.summary.rules ?? []).flatMap((rule) => rule[locale] || rule.en || []);
  return (
    <div className="with-aside">
      <div className="stack">
        {(risk === "high" || risk === "medium") && (
          <p className="notice">
            <span className={`dot ${risk === "high" ? "danger" : "warning"}`} />
            {t.risk[risk]}
          </p>
        )}
        <section className="stack">
          <div>
            <h2>{t.rules}</h2>
            {rules.length > 0 && <p className="muted">{t.rulesHint}</p>}
          </div>
          {rules.length > 0 ? (
            <ol className="timeline">
              {rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          ) : (
            <p className="card pad muted">{t.noRules}</p>
          )}
        </section>
        <section className="stack">
          <div>
            <h2>{t.related}</h2>
            <p className="muted">{view.related.length ? t.relatedHint : t.noRelated}</p>
          </div>
          <ul className="chips">
            {view.related.map((feature) => (
              <li key={feature.id}>
                <Link href={`${base}/features?view=product&node=${feature.id}`} className="chip">
                  {feature.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <aside className="stack">
        <People {...props} title={t.ask} />
        <Sureness view={view} app={app} />
      </aside>
    </div>
  );
}

export async function FeaturesScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale, graph] = await Promise.all([getText(), getLocale(), getGraph(scope)]);
  const t = app.features;
  const { base } = scope;
  const items = listFeatures(graph);
  if (items.length === 0) return <PageHead title={t.title} lead={t.empty} />;
  const view = await getFeature(scope, first(query.node) ?? exampleNodes(graph).feature?.id ?? items[0].id);
  if (!view) notFound();
  const { node, domain } = view;
  const audience = VIEWS.find((v) => v === first(query.view)) ?? "developer";
  const product = audience === "product";
  const plain = product && (node.summary[`${locale}_plain`] || node.summary.en_plain);
  const risk = product ? (await getKnowledgeRisk(scope)).find((r) => r.id === node.id)?.risk : undefined;
  const props = { view, app, locale, base };
  return (
    <div className="feature-layout">
      <FeatureNav items={items} selected={node.id} base={base} view={audience} text={t} />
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
          lead={plain || (summaryOf(node, locale) ?? app.common.noSummary)}
        >
          <nav className="segmented" aria-label={t.viewLabel}>
            {VIEWS.map((v) => (
              <Link
                key={v}
                href={`${base}/features?view=${v}&node=${node.id}`}
                aria-current={v === audience ? "page" : undefined}
                scroll={false}
              >
                {t.views[v]}
              </Link>
            ))}
          </nav>
        </PageHead>
        {product ? <ProductView {...props} risk={risk} /> : <DeveloperView {...props} />}
      </div>
    </div>
  );
}
