// What the app server asks for on behalf of a signed-in user: connect GitHub, list repos, start scans.
import { rows, userClient } from "./backend.mjs";
import { codeOf, KnownError } from "./errors.mjs";
import * as github from "./github.mjs";

const TOKEN = /^github_pat_[A-Za-z0-9_]{30,250}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_REPOS_PER_CALL = 50;
const SCAN_ERRORS = ["scan_limit_reached", "budget_reached", "not_allowed"];

/** The workspace the caller owns. The backend verifies the JWT: a forged or expired one reads nothing. */
async function authorize(header) {
  const jwt = /^Bearer (\S+)$/.exec(header ?? "")?.[1];
  let userId;
  try {
    userId = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")).sub;
  } catch {
    throw new KnownError("not_signed_in", 401);
  }
  if (!userId) throw new KnownError("not_signed_in", 401);
  const client = userClient(jwt);
  const { data, error } = await client
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .eq("role", "owner")
    .limit(1);
  if (error) throw new KnownError("not_signed_in", 401);
  if (data.length === 0) throw new KnownError("not_allowed", 403);
  return { client, userId, workspaceId: data[0].workspace_id };
}

/** Parts that reach AWS come from outside, so the same code runs in Lambda and on a laptop. */
export function createApi({ tokens, startScan, admin }) {
  const actions = {
    async connect({ userId, workspaceId }, { token }) {
      if (typeof token !== "string" || !TOKEN.test(token)) throw new KnownError("token_format");
      const { login, expiresAt } = await github.readIdentity(token);
      if ((await github.listRepos(token, 1)).length === 0) throw new KnownError("token_no_repos");
      await tokens.save(workspaceId, token);
      rows(
        await admin().from("github_connections").upsert({
          workspace_id: workspaceId,
          login,
          token_expires_at: expiresAt,
          connected_by: userId,
          connected_at: new Date().toISOString(),
        }),
      );
      return { login };
    },

    async repos({ workspaceId }) {
      return { repos: await github.listRepos(await tokens.read(workspaceId)) };
    },

    async scan({ client, workspaceId }, { repoIds }) {
      if (!Array.isArray(repoIds) || repoIds.length > MAX_REPOS_PER_CALL || !repoIds.every((id) => UUID.test(id))) {
        throw new KnownError("bad_request");
      }
      const repos = rows(await client.from("repos").select("id, full_name").eq("workspace_id", workspaceId).in("id", repoIds));
      const failed = [];
      for (const repoId of new Set(repoIds)) {
        const repo = repos.find(({ id }) => id === repoId);
        if (!repo) {
          failed.push({ repoId, error: "not_allowed" });
          continue;
        }
        // Asked as the user: the database checks ownership and the daily limits.
        const { data: scanId, error } = await client.rpc("request_scan", { p_repo_id: repoId });
        if (error) {
          failed.push({ repoId, error: SCAN_ERRORS.find((code) => error.message?.includes(code)) ?? "unavailable" });
          continue;
        }
        try {
          await startScan({ scanId, workspaceId, repoId, fullName: repo.full_name });
        } catch (cause) {
          console.error("scan_dispatch_failed", cause.name);
          await failScan(admin(), { scanId, repoId }, "unavailable");
          failed.push({ repoId, error: "unavailable" });
        }
      }
      return { failed };
    },
  };

  return async function handler(event) {
    const answer = (statusCode, body) => ({
      statusCode,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
      body: JSON.stringify(body),
    });
    let action = "unknown";
    try {
      if (event.requestContext?.http?.method !== "POST") throw new KnownError("bad_request", 405);
      let body;
      try {
        body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body);
      } catch {
        throw new KnownError("bad_request");
      }
      if (!Object.hasOwn(actions, body?.action)) throw new KnownError("bad_request");
      action = body.action;
      const caller = await authorize(event.headers?.authorization);
      return answer(200, await actions[action](caller, body));
    } catch (error) {
      const code = codeOf(error);
      // The name and not the message: an unexpected message could quote the request.
      console.error("api_failed", action, code, error.name);
      return answer(error.status ?? 500, { error: code });
    }
  };
}

export async function failScan(admin, { scanId, repoId }, code) {
  const finished = { status: "failed", error: code, finished_at: new Date().toISOString() };
  rows(await admin.from("scans").update(finished).eq("id", scanId).in("status", ["queued", "running"]));
  rows(await admin.from("repos").update({ status: "failed" }).eq("id", repoId));
}
