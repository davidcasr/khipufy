"use client";

import { useActionState } from "react";
import { connectGithub, createWorkspace, updateWorkspace } from "@/app/actions/workspace";
import type { Dictionary, Locale } from "@/i18n";
import { Field, Notice, Submit } from "./form";

type Props = { text: Dictionary["app"]; generic: string };

type FieldsProps = { text: Dictionary["app"]["workspace"]; name?: string; locale: string; error?: string };

/** Name of the company and language of the answers: the same fields at setup and in the settings. */
function WorkspaceFields({ text, name, locale, error }: FieldsProps) {
  return (
    <>
      <Field label={text.name} name="name" autoComplete="organization" maxLength={80} defaultValue={name} error={error} />
      <fieldset>
        <legend className="label">{text.locale}</legend>
        <div className="options">
          <label className="option">
            <input type="radio" name="locale" value="en" defaultChecked={locale === "en"} />
            {text.english}
          </label>
          <label className="option">
            <input type="radio" name="locale" value="es" defaultChecked={locale === "es"} />
            {text.spanish}
          </label>
        </div>
        <p className="hint">{text.localeHint}</p>
      </fieldset>
    </>
  );
}

export function WorkspaceSettingsForm({ text, generic, name, locale }: Props & { name: string; locale: string }) {
  const [state, action, pending] = useActionState(updateWorkspace, {});
  const t = text.settings;
  return (
    <form action={action} className="stack narrow" noValidate>
      <WorkspaceFields
        // A saved form goes back to its defaults, so it starts again from the new ones.
        key={`${name} ${locale}`}
        text={text.workspace}
        name={name}
        locale={locale}
        error={state.error === "name" ? text.workspace.nameError : undefined}
      />
      <Notice tone="danger" text={state.error === "generic" ? generic : undefined} />
      <Notice tone="success" text={state.saved ? t.saved : undefined} />
      <Submit pending={pending} label={t.save} pendingLabel={t.saving} />
    </form>
  );
}

export function WorkspaceForm({ text, generic, locale }: Props & { locale: Locale }) {
  const [state, action, pending] = useActionState(createWorkspace, {});
  const t = text.workspace;
  return (
    <form action={action} className="stack narrow" noValidate>
      <WorkspaceFields text={t} locale={locale} error={state.error === "name" ? t.nameError : undefined} />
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
