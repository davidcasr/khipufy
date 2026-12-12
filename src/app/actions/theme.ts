"use server";

import { cookies } from "next/headers";
import { PREFERENCE, THEME } from "@/lib/cookies";
import { isTheme } from "@/lib/theme";

export async function setTheme(form: FormData) {
  const theme = form.get("theme");
  if (!isTheme(theme)) return;
  (await cookies()).set(THEME, theme, PREFERENCE);
}
