"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Dictionary } from "@/i18n";
import { getLocale } from "@/i18n/request";
import { callAuth } from "@/lib/backend";
import { PENDING_EMAIL, SESSION_COOKIE } from "@/lib/cookies";
import { siteUrl } from "@/lib/site";
import { isEmail } from "@/lib/validation";

export type AuthState = {
  error?: keyof Dictionary["auth"]["errors"] | "link";
  sent?: boolean;
  /** Sent back so that the form keeps what was typed. Never the password. */
  values?: { name?: string; email?: string };
};

const verifiedUrl = `${siteUrl}/sign-in?verified=1`;

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const validPassword = (value: string) => value.length >= 12 && value.length <= 128;

function failure(code: string): AuthState["error"] {
  if (code === "over_request_rate_limit" || code === "429") return "rate";
  if (code === "INVALID_EMAIL_OR_PASSWORD") return "credentials";
  if (code === "EMAIL_NOT_VERIFIED") return "unverified";
  if (code === "INVALID_TOKEN") return "link";
  console.error("auth_failed", code);
  return "generic";
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const values = { name, email };
  if (!name || name.length > 100) return { error: "name", values };
  if (!isEmail(email)) return { error: "email", values };
  if (!validPassword(password)) return { error: "password", values };

  const body = { name, email, password, callbackURL: verifiedUrl };
  const { error } = await callAuth("/sign-up/email", body, await getLocale());
  if (error) return { error: failure(error), values };
  // In a cookie rather than in the URL, so that the address does not end up in access logs.
  (await cookies()).set(PENDING_EMAIL, email, {
    httpOnly: true,
    secure: siteUrl.startsWith("https"),
    sameSite: "lax",
    path: "/check-email",
    maxAge: 60 * 30,
  });
  redirect("/check-email");
}

export async function resendVerification(): Promise<AuthState> {
  const email = (await cookies()).get(PENDING_EMAIL)?.value;
  if (!email) redirect("/sign-in");
  const { error } = await callAuth(
    "/send-verification-email",
    { email, callbackURL: verifiedUrl },
    await getLocale(),
  );
  const reason = error && failure(error);
  // Any other answer would reveal whether the address has an account.
  return reason === "rate" ? { error: reason } : { sent: true };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const values = { email };
  if (!isEmail(email)) return { error: "email", values };

  // For an unconfirmed account the backend mails the link again, and the link has to come back here.
  const body = { email, password, callbackURL: verifiedUrl };
  const { response, error } = await callAuth("/sign-in/email", body, await getLocale());
  if (error) return { error: failure(error), values };

  // The answer may first clear stale variants of the cookie: take the one that has a value.
  for (const line of response.headers.getSetCookie()) {
    const [pair, ...attributes] = line.split(";");
    const name = pair.slice(0, pair.indexOf("=")).trim();
    const value = pair.slice(pair.indexOf("=") + 1);
    if (!name.endsWith(SESSION_COOKIE) || !value) continue;
    const maxAge = attributes.find((a) => a.trim().toLowerCase().startsWith("max-age="))?.split("=")[1];
    (await cookies()).set(name, decodeURIComponent(value), {
      httpOnly: true,
      secure: name.startsWith("__"),
      sameSite: "lax",
      path: "/",
      maxAge: Number(maxAge) || undefined,
    });
    redirect("/app");
  }
  console.error("auth_failed", "NO_SESSION_COOKIE");
  return { error: "generic", values };
}

export async function signOut() {
  const jar = await cookies();
  const session = jar.getAll().find((cookie) => cookie.name.endsWith(SESSION_COOKIE));
  if (session) {
    const header = `${session.name}=${encodeURIComponent(session.value)}`;
    await callAuth("/sign-out", {}, await getLocale(), header).catch(() => null);
    // A __Host- cookie is only removed by a cookie with the same attributes.
    jar.set(session.name, "", {
      httpOnly: true,
      secure: session.name.startsWith("__"),
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  redirect("/sign-in");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const email = text(form, "email").toLowerCase();
  if (!isEmail(email)) return { error: "email", values: { email } };
  const { error } = await callAuth(
    "/request-password-reset",
    { email, redirectTo: `${siteUrl}/reset-password` },
    await getLocale(),
  );
  if (error) return { error: failure(error), values: { email } };
  return { sent: true };
}

export async function resetPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const newPassword = String(form.get("password") ?? "");
  if (!validPassword(newPassword)) return { error: "password" };
  const token = text(form, "token");
  const { error } = await callAuth("/reset-password", { token, newPassword }, await getLocale());
  if (error) return { error: failure(error) };
  redirect("/sign-in?reset=1");
}
