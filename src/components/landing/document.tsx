import type { Metadata } from "next";
import { getDictionary, localeKey, type Locale } from "@/i18n";
import { fontClasses } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";
import { THEME } from "@/lib/cookies";
import { localePath, type SitePath } from "@/lib/site-pages";
import { socialImage } from "@/lib/social-image";

type Head = { path?: SitePath; title?: string; description?: string };

/** Without a title and a description, the ones of the landing page. */
export function landingMetadata(locale: Locale, { path: page = "", ...head }: Head = {}): Metadata {
  const { meta } = getDictionary(locale);
  const title = head.title ? `${head.title} · Khipufy` : meta.title;
  const description = head.description ?? meta.description;
  const path = localePath(locale, page);
  const image = socialImage(locale);
  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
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
      description,
      url: path,
      locale: locale === "es" ? "es_CO" : "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

// Runs before paint so that a first visit from a Spanish browser does not flash the English page.
const detectLocale = `try{var p=location.pathname,s=localStorage.getItem("${localeKey}");if((s==="es"||(!s&&(navigator.language||"").toLowerCase().indexOf("es")===0))&&p.indexOf("/es")!==0)location.replace("/es"+(p==="/"?"":p)+location.search+location.hash)}catch(e){}`;

// Dark unless the visitor picked light with the theme button; never follows the system setting.
const applyTheme = `try{if(/(?:^|; )${THEME}=light(?:;|$)/.test(document.cookie))document.documentElement.dataset.theme="light"}catch(e){}`;

export function LandingDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React hydrates.
    <html lang={locale} className={fontClasses} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
        {locale === "en" && <script dangerouslySetInnerHTML={{ __html: detectLocale }} />}
        <a className="skip" href="#main">
          {getDictionary(locale).common.skip}
        </a>
        {children}
      </body>
    </html>
  );
}
