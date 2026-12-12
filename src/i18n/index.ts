import { en, type Dictionary } from "./en";
import { es } from "./es";

const dictionaries = { en, es } satisfies Record<string, Dictionary>;

export type Locale = keyof typeof dictionaries;

export const defaultLocale: Locale = "en";

export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale];
}
