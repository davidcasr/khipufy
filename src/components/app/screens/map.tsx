import Link from "next/link";
import { getLocale, getText } from "@/i18n/request";
import { getMap, LAYERS } from "@/lib/map";
import { getScope } from "@/lib/scope";
import { EcosystemMapView } from "../ecosystem-map";
import { first, PageHead, type Query } from "../ui";

export async function MapScreen({ demo, query }: { demo: boolean; query: Query }) {
  const scope = await getScope(demo);
  const layer = LAYERS.find((l) => l === first(query.layer)) ?? "system";
  const [{ app }, locale, map] = await Promise.all([getText(), getLocale(), getMap(scope, layer)]);
  const t = app.map;
  return (
    <>
      <PageHead title={t.title} lead={t.leads[layer]}>
        <nav className="segmented" aria-label={t.layersLabel}>
          {LAYERS.map((l) => (
            <Link
              key={l}
              href={l === "system" ? `${scope.base}/map` : `${scope.base}/map?layer=${l}`}
              aria-current={l === layer ? "page" : undefined}
            >
              {t.layers[l]}
            </Link>
          ))}
        </nav>
      </PageHead>
      {/* Each layer starts with nothing selected. */}
      <EcosystemMapView key={layer} map={map} text={app} locale={locale} base={scope.base} />
    </>
  );
}
