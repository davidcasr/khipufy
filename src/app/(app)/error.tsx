"use client";

import { getDictionary, isLocale } from "@/i18n";

/** Runs in the browser, so it takes the language from the document. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  const lang = typeof document === "undefined" ? undefined : document.documentElement.lang;
  return (
    <main className="centered">
      <button className="btn" onClick={reset}>
        {getDictionary(isLocale(lang) ? lang : undefined).common.error}
      </button>
    </main>
  );
}
