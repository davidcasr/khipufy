import "server-only";
import { cookies, headers } from "next/headers";
import { defaultLocale, getDictionary, isLocale, localeKey, type Locale } from "./index";

/** Language of the app pages: the saved choice, else the browser's first language. */
export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(localeKey)?.value;
  if (isLocale(saved)) return saved;
  const preferred = (await headers()).get("accept-language")?.slice(0, 2).toLowerCase();
  return isLocale(preferred) ? preferred : defaultLocale;
}

export async function getText() {
  return getDictionary(await getLocale());
}
