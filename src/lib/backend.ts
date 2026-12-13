import "server-only";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { cookies } from "next/headers";
import { cache } from "react";

function config() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("The Amplify backend is not configured for this environment");
  return { url, key };
}

export type Client = ReturnType<typeof createClient>;

/** Data API as a signed-out visitor. Row level security decides what it can see. */
export function publicClient() {
  const { url, key } = config();
  return createClient(url, key);
}

/** The signed-in session of this request, or null. Read once per request. */
export const getSession = cache(async () => {
  const { url, key } = config();
  const auth = createServerAuth({
    baseUrl: `${url}/auth`,
    publishableKey: key,
    cookies: await cookies(),
  });
  const { data } = await auth.getSession();
  return data.session;
});

/** Data API as the signed-in user, or null when nobody is signed in. */
export async function userClient() {
  const session = await getSession();
  if (!session) return null;
  const { url, key } = config();
  return createClient(url, key, { webTokenProvider: async () => session.access_token });
}

/**
 * Data API as service_role, signed with the role of this environment. It skips row level security:
 * use it only to count questions and their cost (lib/chat/limits.ts), never to read a graph.
 */
export function serviceClient(): Client {
  return createClient(config().url, { awsCredentialsProvider: fromNodeProviderChain() });
}

/** Calls an auth route from server code. Returns the error code, or null when it worked. */
export async function callAuth(path: string, body: object, locale: string, cookie?: string) {
  const { url, key } = config();
  const response = await fetch(`${url}/auth${path}`, {
    method: "POST",
    headers: {
      apikey: key,
      "content-type": "application/json",
      origin: new URL(url).origin,
      "x-amplifygen3-locale": locale,
      ...(cookie && { cookie }),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (response.ok) return { response, error: null };
  const answer = await response.json().catch(() => ({}));
  return { response, error: String(answer.code ?? response.status) };
}
