import { en, type Dictionary } from "./en";
import { es } from "./es";

const dictionaries = { en, es } satisfies Record<string, Dictionary>;

export type { Dictionary };
export type Locale = keyof typeof dictionaries;

export const defaultLocale: Locale = "en";

/** Cookie and localStorage key with the language the visitor chose. */
export const localeKey = "kf-lang";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(dictionaries, value);
}

export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale];
}

/** Replaces {name} placeholders. */
export function format(text: string, values: object): string {
  return text.replace(/\{(\w+)\}/g, (match, name) => String((values as Record<string, unknown>)[name] ?? match));
}
