import type { Metadata } from "next";
import { getDictionary, localeKey, type Locale } from "@/i18n";
import { fontClasses } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";

type Page = "" | "/privacy";

/** Address of a landing page in each language: English at the root, Spanish under /es. */
export function localePath(locale: Locale, page: Page = ""): string {
  return (locale === "es" ? `/es${page}` : page) || "/";
}

export function landingMetadata(locale: Locale, page: Page = ""): Metadata {
  const { meta, privacy } = getDictionary(locale);
  const title = page ? `${privacy.title} · Khipufy` : meta.title;
  const path = localePath(locale, page);
  const image = {
    url: `/og/${locale}`,
    width: 1200,
    height: 630,
    alt: meta.ogTitle,
  };
  return {
    metadataBase: new URL(siteUrl),
    title,
    description: meta.description,
    alternates: {
      canonical: path,
      languages: {
        en: localePath("en", page),
        es: localePath("es", page),
        "x-default": localePath("en", page),
      },
    },
    openGraph: {
      type: "website",
      siteName: "Khipufy",
      title,
      description: meta.description,
      url: path,
      locale: locale === "es" ? "es_CO" : "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description: meta.description, images: [image.url] },
  };
}

// Runs before paint so that a first visit from a Spanish browser does not flash the English page.
const detectLocale = `try{var p=location.pathname,s=localStorage.getItem("${localeKey}");if((s==="es"||(!s&&(navigator.language||"").toLowerCase().indexOf("es")===0))&&p.indexOf("/es")!==0)location.replace("/es"+(p==="/"?"":p)+location.search+location.hash)}catch(e){}`;

export function LandingDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <html lang={locale} className={fontClasses}>
      <body>
        {locale === "en" && <script dangerouslySetInnerHTML={{ __html: detectLocale }} />}
        <a className="skip" href="#main">
          {getDictionary(locale).common.skip}
        </a>
        {children}
      </body>
    </html>
  );
}
