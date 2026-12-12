"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signIn,
  signUp,
  type AuthState,
} from "@/app/actions/auth";
import type { Dictionary } from "@/i18n";
import { Field, Notice, Submit } from "./form";

type Text = Dictionary["auth"];

function errorText(text: Text, error: AuthState["error"]) {
  return error && (error === "link" ? text.reset.invalidLink : text.errors[error]);
}

/** Splits the error between the field it belongs to and the form. */
function useErrors(text: Text, state: AuthState) {
  const message = errorText(text, state.error);
  const own = (field: AuthState["error"]) => (state.error === field ? message : undefined);
  const general = ["name", "email", "password"].includes(state.error ?? "") ? undefined : message;
  return { own, general };
}

export function SignUpForm({ text, privacyUrl }: { text: Text; privacyUrl: string }) {
  const [state, action, pending] = useActionState(signUp, {});
  const { own, general } = useErrors(text, state);
  return (
    <form action={action} className="stack" noValidate>
      <Field label={text.fields.name} name="name" autoComplete="name" defaultValue={state.values?.name} error={own("name")} />
      <Field label={text.fields.email} name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={own("email")} />
      <Field label={text.fields.password} name="password" type="password" autoComplete="new-password" hint={text.signUp.passwordHint} error={own("password")} />
      <Notice tone="danger" text={general} />
      <Submit pending={pending} label={text.signUp.submit} pendingLabel={text.signUp.pending} />
      <p className="hint">
        {text.signUp.privacyBefore} <a href={privacyUrl}>{text.signUp.privacyLink}</a>.
      </p>
    </form>
  );
}

export function SignInForm({ text }: { text: Text }) {
  const [state, action, pending] = useActionState(signIn, {});
  const { own, general } = useErrors(text, state);
  return (
    <form action={action} className="stack" noValidate>
      <Field label={text.fields.email} name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={own("email")} />
      <Field label={text.fields.password} name="password" type="password" autoComplete="current-password" />
      <Notice tone="danger" text={general} />
      <Submit pending={pending} label={text.signIn.submit} pendingLabel={text.signIn.pending} />
      <Link href="/forgot-password" className="hint">
        {text.signIn.forgot}
      </Link>
    </form>
  );
}

export function ResendForm({ text }: { text: Text }) {
  const [state, action, pending] = useActionState(resendVerification, {} as AuthState);
  return (
    <form action={action} className="stack">
      <Notice tone="danger" text={errorText(text, state.error)} />
      <Notice tone="success" text={state.sent ? text.check.resent : undefined} />
      <button className="btn" disabled={pending}>
        {text.check.resend}
      </button>
    </form>
  );
}

export function ForgotForm({ text }: { text: Text }) {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  const { own, general } = useErrors(text, state);
  if (state.sent) return <Notice tone="success" text={text.forgot.sent} />;
  return (
    <form action={action} className="stack" noValidate>
      <Field label={text.fields.email} name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={own("email")} />
      <Notice tone="danger" text={general} />
      <Submit pending={pending} label={text.forgot.submit} pendingLabel={text.forgot.pending} />
    </form>
  );
}

export function ResetForm({ text, token }: { text: Text; token: string }) {
  const [state, action, pending] = useActionState(resetPassword, {});
  const { own, general } = useErrors(text, state);
  return (
    <form action={action} className="stack" noValidate>
      <input type="hidden" name="token" value={token} />
      <Field label={text.reset.label} name="password" type="password" autoComplete="new-password" hint={text.signUp.passwordHint} error={own("password")} />
      <Notice tone="danger" text={general} />
      <Submit pending={pending} label={text.reset.submit} pendingLabel={text.reset.pending} />
      {state.error === "link" && <Link href="/forgot-password">{text.reset.newLink}</Link>}
    </form>
  );
}
