"use client";

import { localeKey, type Locale } from "@/i18n";

type Props = { current: Locale; label: string; paths: Record<Locale, string> };

const YEAR = 60 * 60 * 24 * 365;

function remember(locale: Locale) {
  document.cookie = `${localeKey}=${locale}; path=/; max-age=${YEAR}; samesite=lax`;
  try {
    localStorage.setItem(localeKey, locale);
  } catch {
    // Storage can be blocked; the cookie and the URL still carry the choice.
  }
}

/** Links to the same page in the other language and remembers the choice, also for the app. */
export function LanguageSwitch({ current, label, paths }: Props) {
  return (
    <div className="lang" role="group" aria-label={label}>
      {(Object.keys(paths) as Locale[]).map((locale) => (
        // A full page load: each language is its own document.
        <a
          key={locale}
          href={paths[locale]}
          hrefLang={locale}
          lang={locale}
          aria-current={locale === current ? "page" : undefined}
          onClick={() => remember(locale)}
        >
          {locale.toUpperCase()}
        </a>
      ))}
    </div>
  );
}
