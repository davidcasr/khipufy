import "server-only";
import { getSession } from "./backend";

export type GithubRepo = {
  fullName: string;
  defaultBranch: string;
  language: string | null;
  pushedAt: string | null;
};

type Answers = {
  connect: { login: string };
  repos: { repos: GithubRepo[] };
  scan: { failed: { repoId: string; error: string }[] };
};

/**
 * Calls the API function that keeps the GitHub token and starts scans (functions/template.yaml).
 * The app server never reads the token back: it only forwards it once, when the user pastes it.
 */
export async function callScanApi<Action extends keyof Answers>(
  action: Action,
  payload: object = {},
): Promise<{ data: Answers[Action]; error: null } | { data: null; error: string }> {
  const url = process.env.SCAN_API_URL;
  const session = await getSession();
  if (!url || !session) return { data: null, error: url ? "not_signed_in" : "not_configured" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ ...payload, action }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const answer = await response.json();
    if (response.ok) return { data: answer, error: null };
    return { data: null, error: String(answer.error ?? response.status) };
  } catch (cause) {
    console.error("scan_api_failed", action, cause instanceof Error ? cause.name : "unknown");
    return { data: null, error: "unavailable" };
  }
}
