// The API and the scanner against the local stack (aws amplifygen3 local run) and a fake GitHub.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { gzipSync } from "node:zlib";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { pack } from "tar-stream";

process.env.BACKEND_URL = "http://localhost:3001";
process.env.BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
process.env.GITHUB_API = "http://127.0.0.1:3999";
const { createApi } = await import("../src/api.mjs");
const { adminClient, userClient } = await import("../src/backend.mjs");
const { createScanner } = await import("../src/scan-repo.mjs");
const { KnownError } = await import("../src/errors.mjs");

const SHA = "a".repeat(40);
const GOOD = `github_pat_${"g".repeat(40)}`;
const EMPTY = `github_pat_${"e".repeat(40)}`;
const run = Date.now().toString(36);
const saved = new Map();
const started = [];
const tokens = {
  save: async (id, token) => void saved.set(id, token),
  read: async (id) => {
    if (!saved.has(id)) throw new KnownError("not_connected");
    return saved.get(id);
  },
};
const local = async () => ({ accessKeyId: "local", secretAccessKey: "local" });
const admin = () => adminClient(local);
const api = createApi({ tokens, admin, startScan: async (scan) => void started.push(scan) });
const scanner = createScanner({ tokens, admin });
const users = createServerAdmin({ baseUrl: `${process.env.BACKEND_URL}/auth` });
let github;
let user;

async function archive(files) {
  const tar = pack();
  for (const [name, text] of Object.entries(files)) tar.entry({ name: `acme-shop-abc/${name}` }, text);
  tar.finalize();
  const chunks = [];
  for await (const chunk of tar) chunks.push(chunk);
  return gzipSync(Buffer.concat(chunks));
}

async function fakeGithub(request, response) {
  const token = request.headers.authorization?.slice(7);
  const json = (status, body, headers = {}) =>
    response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
  if (token !== GOOD && token !== EMPTY) return json(401, {});
  const { pathname } = new URL(request.url, "http://x");
  if (pathname === "/user") {
    return json(200, { login: "acme-owner" }, { "github-authentication-token-expiration": "2027-01-31 10:00:00 UTC" });
  }
  if (pathname === "/user/repos") {
    return json(200, token === EMPTY ? [] : [{ full_name: "acme/shop", default_branch: "main", language: "Go", pushed_at: "2026-01-01T00:00:00Z" }]);
  }
  if (pathname === "/repos/acme/shop/commits/HEAD") return json(200, { sha: SHA });
  if (pathname === `/repos/acme/shop/tarball/${SHA}`) {
    return response.end(await archive({ "main.go": 'db.Query("SELECT id FROM sales.orders WHERE id = 1")', "logo.bin": "\0\0" }));
  }
  if (pathname === "/graphql") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const pageInfo = { hasNextPage: false, endCursor: null };
    const person = { name: "Ana", email: "ana@example.com", user: { login: "ana" } };
    const nodes = [{ authoredDate: "2026-01-02T00:00:00Z", additions: 5, deletions: 1, parents: { totalCount: 1 }, author: person }];
    if (body.includes("history")) return json(200, { data: { repository: { object: { history: { pageInfo, nodes } } } } });
    const reviews = { nodes: [{ submittedAt: "2026-01-03T00:00:00Z", author: { login: "beto" } }] };
    return json(200, { data: { repository: { pullRequests: { pageInfo, nodes: [{ author: { login: "ana" }, reviews }] } } } });
  }
  json(404, {});
}

const call = async (body, jwt = user.jwt) => {
  const answer = await api({
    requestContext: { http: { method: "POST" } },
    headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
    body: JSON.stringify(body),
  });
  return { status: answer.statusCode, ...JSON.parse(answer.body) };
};

before(async () => {
  github = createServer(fakeGithub).listen(3999, "127.0.0.1");
  const email = `api-${run}@example.com`;
  const password = "Correct-horse-42!";
  const created = await users.createUser({ email, password, name: "Owner" });
  const id = created.data.user?.id ?? created.data.id;
  await users.updateUser({ userId: id, data: { emailVerified: true } });
  const auth = `${process.env.BACKEND_URL}/auth`;
  const headers = { apikey: "hpk_v1.local", "content-type": "application/json", origin: process.env.BACKEND_URL };
  const signIn = await fetch(`${auth}/sign-in/email`, { method: "POST", headers, body: JSON.stringify({ email, password }) });
  const cookie = signIn.headers.getSetCookie().map((line) => line.split(";")[0]).filter((pair) => !pair.endsWith("=")).join("; ");
  const { token } = await (await fetch(`${auth}/token`, { headers: { apikey: "hpk_v1.local", cookie } })).json();
  user = { id, jwt: token, client: userClient(token) };
});

after(async () => {
  if (user.workspace) await admin().from("workspaces").delete().eq("id", user.workspace);
  await users.deleteUser({ userId: user.id });
  github.close();
});

test("refuses callers without a valid session or a workspace", async () => {
  assert.deepEqual(await call({ action: "repos" }, null), { status: 401, error: "not_signed_in" });
  const [head, , signature] = user.jwt.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: user.id, role: "authenticated", exp: 4102444800 })).toString("base64url");
  assert.deepEqual(await call({ action: "repos" }, `${head}.${forged}.${signature}`), { status: 401, error: "not_signed_in" });
  assert.deepEqual(await call({ action: "repos" }), { status: 403, error: "not_allowed" });
  assert.equal((await call({ action: "constructor" })).error, "bad_request");
});

test("connects GitHub, lists repos and scans", async () => {
  user.workspace = (await user.client.rpc("create_workspace", { p_name: "Api", p_slug: `api-${run}` })).data;
  assert.equal((await call({ action: "repos" })).error, "not_connected");
  assert.equal((await call({ action: "connect", token: "ghp_classic" })).error, "token_format");
  assert.equal((await call({ action: "connect", token: `github_pat_${"x".repeat(40)}` })).error, "token_invalid");
  assert.equal((await call({ action: "connect", token: EMPTY })).error, "token_no_repos");
  assert.equal(saved.size, 0);
  assert.deepEqual(await call({ action: "connect", token: GOOD }), { status: 200, login: "acme-owner" });
  const connection = (await user.client.from("github_connections").select("*").single()).data;
  assert.equal(new Date(connection.token_expires_at).toISOString(), "2027-01-31T10:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(connection), /github_pat_/);
  assert.equal((await call({ action: "repos" })).repos[0].fullName, "acme/shop");

  const added = await user.client.from("repos").insert({ workspace_id: user.workspace, full_name: "acme/shop" }).select("id").single();
  assert.deepEqual(await call({ action: "scan", repoIds: [added.data.id] }), { status: 200, failed: [] });
  await scanner(started.pop());
  const repo = (await user.client.from("repos").select("status, last_scanned_sha").eq("workspace_id", user.workspace).single()).data;
  assert.deepEqual(repo, { status: "ready", last_scanned_sha: SHA });
  const nodes = (await user.client.from("nodes").select("key").eq("workspace_id", user.workspace).order("key")).data.map((n) => n.key);
  for (const key of ["person:github:ana", "person:github:beto", "service:shop", "table:sales.orders"]) assert.ok(nodes.includes(key), key);
});

test("a scan that fails says why, and other people's repos are refused", async () => {
  const added = await user.client.from("repos").insert({ workspace_id: user.workspace, full_name: "acme/gone" }).select("id").single();
  await call({ action: "scan", repoIds: [added.data.id] });
  await scanner(started.pop());
  const scans = (await user.client.from("scans").select("status, error").eq("repo_id", added.data.id)).data;
  assert.deepEqual(scans, [{ status: "failed", error: "repo_not_accessible" }]);
  const other = crypto.randomUUID();
  assert.deepEqual((await call({ action: "scan", repoIds: [other] })).failed, [{ repoId: other, error: "not_allowed" }]);
});

test("the daily limit reaches the user", async () => {
  const { id } = (await user.client.from("repos").select("id").eq("full_name", "acme/shop").single()).data;
  let failed = [];
  for (let i = 0; i < 25 && failed.length === 0; i++) ({ failed } = await call({ action: "scan", repoIds: [id] }));
  assert.equal(failed[0].error, "scan_limit_reached");
});
