"use client";

import { useActionState } from "react";
import { connectGithub, createWorkspace } from "@/app/actions/workspace";
import type { Dictionary, Locale } from "@/i18n";
import { Field, Notice, Submit } from "./form";

type Props = { text: Dictionary["app"]; generic: string };

export function WorkspaceForm({ text, generic, locale }: Props & { locale: Locale }) {
  const [state, action, pending] = useActionState(createWorkspace, {});
  const t = text.workspace;
  return (
    <form action={action} className="stack narrow" noValidate>
      <Field
        label={t.name}
        name="name"
        autoComplete="organization"
        maxLength={80}
        error={state.error === "name" ? t.nameError : undefined}
      />
      <fieldset>
        <legend className="label">{t.locale}</legend>
        <div className="options">
          <label className="option">
            <input type="radio" name="locale" value="en" defaultChecked={locale === "en"} />
            {t.english}
          </label>
          <label className="option">
            <input type="radio" name="locale" value="es" defaultChecked={locale === "es"} />
            {t.spanish}
          </label>
        </div>
        <p className="hint">{t.localeHint}</p>
      </fieldset>
      <Notice tone="danger" text={state.error === "generic" ? generic : undefined} />
      <Submit pending={pending} label={t.submit} pendingLabel={t.pending} />
    </form>
  );
}

export function ConnectForm({ text, generic, replacing }: Props & { replacing: boolean }) {
  const [state, action, pending] = useActionState(connectGithub, {});
  const t = text.connect;
  const error = state.error && (state.error === "generic" ? generic : t.errors[state.error]);
  return (
    <form action={action} className="stack" noValidate>
      <Field
        label={t.token}
        name="token"
        type="password"
        className="input mono"
        autoComplete="off"
        spellCheck={false}
        placeholder="github_pat_…"
        error={error}
        hint={replacing ? t.replaceHint : undefined}
      />
      <p className="hint">{t.storage}</p>
      <Submit pending={pending} label={t.submit} pendingLabel={t.pending} />
    </form>
  );
}
