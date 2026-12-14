import { getDictionary, type Locale } from "@/i18n";

/** Image shown when a link is shared. The files are in `public/og`, one per language. */
export function socialImage(locale: Locale) {
  return { url: `/og/${locale}.png`, width: 1200, height: 630, alt: getDictionary(locale).meta.ogTitle };
}
