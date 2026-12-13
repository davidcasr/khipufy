"use client";

import { getDictionary, isLocale } from "@/i18n";

/** Runs in the browser, so it takes the language from the document. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  const lang = typeof document === "undefined" ? undefined : document.documentElement.lang;
  const { errors } = getDictionary(isLocale(lang) ? lang : undefined).app;
  return (
    <main className="centered">
      <section className="card blank" role="alert">
        <h1>{errors.title}</h1>
        <p className="muted">{errors.text}</p>
        <button className="btn" onClick={reset}>
          {errors.retry}
        </button>
      </section>
    </main>
  );
}
