import type { Metadata } from "next";
import { CopyButton } from "@/components/app/copy-button";
import { Rich } from "@/components/rich";
import { getDictionary, type Locale } from "@/i18n";
import { contactEmail, demoIn, mcpCommand } from "@/lib/site";
import { localePath, SITE_PAGES, type PageKey } from "@/lib/site-pages";
import { Footer, Nav } from "./chrome";
import { landingMetadata } from "./document";
import { Effects } from "./effects";
import { PageArt } from "./page-art";

/** Screen of the demo that shows what the page explains. The other pages open its home. */
const DEMO_SCREENS: Partial<Record<PageKey, string>> = {
  impact: "/impact",
  experts: "/experts",
  features: "/features",
  map: "/map",
};
const ORDER = Object.keys(SITE_PAGES) as PageKey[];

export function sitePageMetadata(locale: Locale, page: PageKey): Metadata {
  const { name, description } = getDictionary(locale).pages[page];
  return landingMetadata(locale, { path: SITE_PAGES[page], title: name, description });
}

/** Dictionary text where {email} becomes a link. */
function WithEmail({ text }: { text: string }) {
  const [before, after] = text.split("{email}");
  if (after === undefined) return <Rich text={text} />;
  return (
    <>
      {before}
      <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
      {after}
    </>
  );
}

export function SitePage({ locale, page }: { locale: Locale; page: PageKey }) {
  const t = getDictionary(locale);
  const { title, lead, points, detail, limits } = t.pages[page];
  const related = [1, 2, 3].map((step) => ORDER[(ORDER.indexOf(page) + step) % ORDER.length]);
  return (
    <>
      <Nav locale={locale} page={SITE_PAGES[page]} />
      <main id="main" className="site-page">
        <header className="wrap page-top">
          <div>
            <h1>{title}</h1>
            <p className="lead">{lead}</p>
            <div className="acts">
              <a className="btn primary lg glow" href={demoIn(locale, DEMO_SCREENS[page])}>
                {t.hero.demo}
              </a>
              <a className="btn lg" href={`${localePath(locale)}#join`}>
                {t.hero.early}
              </a>
            </div>
          </div>
          <PageArt name={page} locale={locale} />
        </header>

        {page === "mcp" && (
          <div className="wrap">
            <div className="command">
              <pre tabIndex={0}>{mcpCommand}</pre>
              <CopyButton value={mcpCommand} text={t.pages} />
            </div>
          </div>
        )}

        <section>
          <div className="wrap points">
            {points.map((point) => (
              <div key={point.title}>
                <h2>{point.title}</h2>
                <p>{point.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="wrap">
            <h2 id="detail">{detail.title}</h2>
            <p className="lead">
              <Rich text={detail.lead} />
            </p>
            <div
              className={detail.head.length > 2 ? "facts wide" : "facts"}
              tabIndex={0}
              role="region"
              aria-labelledby="detail"
            >
              <table>
                <thead>
                  <tr>
                    {detail.head.map((cell) => (
                      <th key={cell} scope="col">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detail.rows.map(([first, ...rest]) => (
                    <tr key={first}>
                      <th scope="row">
                        <Rich text={first} />
                      </th>
                      {rest.map((cell, i) => (
                        <td key={i}>
                          <Rich text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section>
          <div className="wrap limits">
            <h2>{limits.title}</h2>
            <ul>
              {limits.items.map((item) => (
                <li key={item}>
                  <WithEmail text={item} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <div className="wrap">
            <h2>{t.pages.related}</h2>
            <div className="related">
              {related.map((key) => (
                <a key={key} href={localePath(locale, SITE_PAGES[key])}>
                  <b>{t.pages[key].name}</b>
                  <span>{t.pages[key].hint}</span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer locale={locale} page={SITE_PAGES[page]} />
      <Effects />
    </>
  );
}
