"use client";

import { useActionState } from "react";
import { joinWaitlist, type WaitlistState } from "@/app/actions/waitlist";
import type { Dictionary, Locale } from "@/i18n";

type Props = { locale: Locale; source: "hero" | "footer"; text: Dictionary["join"] };

export function WaitlistForm({ locale, source, text }: Props) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlist, "idle");
  const message = state === "idle" ? text.fine : text[state];
  const bad = state === "invalid" || state === "failed";
  return (
    <>
      <form className="wl" action={action} noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="source" value={source} />
        <div className="trap" aria-hidden="true">
          <label>
            {text.honeypot}
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder={text.placeholder}
          aria-label={text.email}
          aria-invalid={state === "invalid"}
          aria-describedby="waitlist-message"
        />
        <button className="btn primary lg glow" disabled={pending}>
          {pending ? text.sending : text.submit}
        </button>
      </form>
      <p
        className={`fine${state === "success" ? " ok" : ""}${bad ? " bad" : ""}`}
        id="waitlist-message"
        aria-live="polite"
      >
        {message}
      </p>
    </>
  );
}
