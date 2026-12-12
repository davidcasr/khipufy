import type { Locale } from "@/i18n";

export function formatDate(value: string | null, locale: Locale, empty = ""): string {
  if (!value) return empty;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}
