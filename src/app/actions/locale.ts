"use server";

import { cookies } from "next/headers";
import { isLocale, localeKey } from "@/i18n";
import { PREFERENCE } from "@/lib/cookies";

export async function setLocale(form: FormData) {
  const locale = form.get("locale");
  if (!isLocale(locale)) return;
  (await cookies()).set(localeKey, locale, PREFERENCE);
}
