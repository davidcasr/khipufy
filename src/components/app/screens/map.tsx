import Link from "next/link";
import { getLocale, getText } from "@/i18n/request";
import type { Demo } from "@/lib/demos";
import { getKhipu, getMap, LAYERS } from "@/lib/map";
import { getScope } from "@/lib/scope";
import { EcosystemMapView } from "../ecosystem-map";
import { KhipuView } from "../khipu-view";
import { first, PageHead, type Query } from "../ui";

export async function MapScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  // The khipu opens first: it starts with a finding, and the connections are one click away.
  const khipu = first(query.view) !== "links" && !first(query.layer);
  const layer = LAYERS.find((l) => l === first(query.layer)) ?? "system";
  const [{ app }, locale, data] = await Promise.all([getText(), getLocale(), khipu ? getKhipu(scope) : getMap(scope, layer)]);
  const t = app.map;
  const home = `${scope.base}/map`;
  return (
    <>
      <PageHead title={t.title} lead={khipu ? t.khipu.lead : t.leads[layer]}>
        <nav className="segmented" aria-label={t.viewsLabel}>
          <Link href={home} aria-current={khipu ? "page" : undefined}>
            {t.views.khipu}
          </Link>
          <Link href={`${home}?view=links`} aria-current={khipu ? undefined : "page"}>
            {t.views.links}
          </Link>
        </nav>
      </PageHead>
      {!khipu && (
        <nav className="segmented layers" aria-label={t.layersLabel}>
          {LAYERS.map((l) => (
            <Link key={l} href={l === "system" ? `${home}?view=links` : `${home}?view=links&layer=${l}`} aria-current={l === layer ? "page" : undefined}>
              {t.layers[l]}
            </Link>
          ))}
        </nav>
      )}
      {"pendants" in data ? (
        <KhipuView khipu={data} text={app} locale={locale} base={scope.base} />
      ) : (
        // Each layer starts with nothing selected.
        <EcosystemMapView key={layer} map={data} text={app} locale={locale} base={scope.base} />
      )}
    </>
  );
}
