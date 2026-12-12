"use server";

import { isLocale } from "@/i18n";
import { publicClient } from "@/lib/backend";
import { isEmail } from "@/lib/validation";

export type WaitlistState = "idle" | "success" | "invalid" | "failed";

export async function joinWaitlist(_: WaitlistState, form: FormData): Promise<WaitlistState> {
  // Only bots fill in the hidden field. They get the same answer as everyone else.
  if (form.get("website")) return "success";

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const locale = form.get("locale");
  const source = form.get("source");
  if (!isEmail(email)) return "invalid";
  if (!isLocale(locale) || (source !== "hero" && source !== "footer")) return "failed";

  const { error } = await publicClient().from("waitlist_entries").insert({ email, locale, source });
  // The database skips emails it already has; only two requests at the same instant collide.
  if (error && error.code !== "WRITE_CONFLICT") {
    console.error("waitlist_insert_failed", error.code);
    return "failed";
  }
  return "success";
}
