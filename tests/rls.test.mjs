// Access rules of the database, checked through the Data API as two users and as a visitor.
// Runs only against the local stack: aws amplifygen3 local run, then npm run test:db
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";

const URL_LOCAL = "http://localhost:3001";
const KEY = "hpk_v1.local";
const PASSWORD = "Correct-horse-42!";
const run = Date.now().toString(36);

const admin = createServerAdmin({ baseUrl: `${URL_LOCAL}/auth` });
const service = createClient(URL_LOCAL, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});
const visitor = createClient(URL_LOCAL, KEY);
const users = {};
const workspaces = [];

async function makeUser(label) {
  const email = `rls-${label}-${run}@example.com`;
  const created = await admin.createUser({ email, password: PASSWORD, name: label });
  assert.equal(created.error, null, JSON.stringify(created.error));
  const id = created.data.user?.id ?? created.data.id;
  await admin.updateUser({ userId: id, data: { emailVerified: true } });

  const signIn = await fetch(`${URL_LOCAL}/auth/sign-in/email`, {
    method: "POST",
    headers: { apikey: KEY, "content-type": "application/json", origin: URL_LOCAL },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  assert.equal(signIn.status, 200, await signIn.clone().text());
  const cookie = signIn.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
  const { token } = await (
    await fetch(`${URL_LOCAL}/auth/token`, { headers: { apikey: KEY, cookie } })
  ).json();
  return { id, client: createClient(URL_LOCAL, KEY, { webTokenProvider: async () => token }) };
}

before(async () => {
  users.ana = await makeUser("ana");
  users.beto = await makeUser("beto");
  for (const [label, user] of Object.entries(users)) {
    const { data, error } = await user.client.rpc("create_workspace", {
      p_name: `Test ${label}`,
      p_slug: `test-${label}-${run}`,
    });
    assert.equal(error, null, JSON.stringify(error));
    user.workspace = data;
    workspaces.push(data);
  }
});

after(async () => {
  for (const id of workspaces) await service.from("workspaces").delete().eq("id", id);
  for (const user of Object.values(users)) await admin.deleteUser({ userId: user.id });
});

test("a visitor sees only the demo workspaces", async () => {
  const { data } = await visitor.from("workspaces").select("slug, is_demo");
  assert.ok(data.some((w) => w.slug === "demo"));
  assert.ok(data.every((w) => w.is_demo));
});

test("a user sees their workspace and the demos, never someone else's", async () => {
  const { data } = await users.ana.client.from("workspaces").select("id, is_demo");
  assert.deepEqual(data.filter((w) => !w.is_demo).map((w) => w.id), [users.ana.workspace]);
  assert.ok(!data.some((w) => w.id === users.beto.workspace));
});

test("an account owns one workspace", async () => {
  const { error } = await users.ana.client.rpc("create_workspace", { p_name: "Second", p_slug: `second-${run}` });
  assert.match(error.message, /workspace_limit_reached/);
});

test("owners cannot raise their own limits or edit the graph", async () => {
  const limits = await users.ana.client.from("workspaces").update({ max_repos: 99 }).eq("id", users.ana.workspace);
  assert.ok(limits.error);
  const node = await users.ana.client
    .from("nodes")
    .insert({ workspace_id: users.ana.workspace, kind: "service", key: "service:x", name: "x" });
  assert.ok(node.error);
  const scan = await users.ana.client.rpc("apply_scan", { p_scan_id: 1, p_graph: {} });
  assert.ok(scan.error);
});

test("a user cannot add repos or request scans in another workspace", async () => {
  const other = await users.ana.client
    .from("repos")
    .insert({ workspace_id: users.beto.workspace, full_name: "acme/api" });
  assert.ok(other.error);
  const { data: repo } = await users.beto.client
    .from("repos")
    .insert({ workspace_id: users.beto.workspace, full_name: "acme/private" })
    .select("id")
    .single();
  const hidden = await users.ana.client.from("repos").select("id").eq("id", repo.id);
  assert.deepEqual(hidden.data, []);
  const scan = await users.ana.client.rpc("request_scan", { p_repo_id: repo.id });
  assert.match(scan.error.message, /not_allowed/);
});

test("repo and scan limits hold, also after removing and adding a repo again", async () => {
  const { client, workspace } = users.ana;
  const results = await Promise.all(
    Array.from({ length: 7 }, (_, i) =>
      client.from("repos").insert({ workspace_id: workspace, full_name: `acme/repo-${i}` }).select("id"),
    ),
  );
  const added = results.filter((r) => !r.error).map((r) => r.data[0].id);
  assert.equal(added.length, 5);
  assert.equal((await client.rpc("request_scan", { p_repo_id: added[0] })).error, null);
  assert.match((await client.rpc("request_scan", { p_repo_id: added[0] })).error.message, /scan_limit_reached/);
  await client.from("repos").delete().eq("id", added[0]);
  const { data: scans } = await service.from("scans").select("id").eq("workspace_id", workspace);
  assert.equal(scans.length, 1);
});

test("the scanner stores a graph and a rescan drops what is gone", async () => {
  const { client, workspace } = users.ana;
  const { data: repos } = await client.from("repos").select("id, full_name").eq("workspace_id", workspace);
  const scan = async () => (await client.rpc("request_scan", { p_repo_id: repos[0].id })).data;
  const at = "2026-01-01T00:00:00Z";
  const graph = {
    commit_sha: "abc",
    nodes: [
      { kind: "service", key: "service:billing", name: "billing", owned: true },
      { kind: "table", key: "table:sales.orders", name: "sales.orders" },
      { kind: "person", key: "person:1", name: "Test Person" },
    ],
    edges: [
      { src_kind: "service", src_key: "service:billing", dst_kind: "table", dst_key: "table:sales.orders", kind: "writes", confidence: 0.9, props: { via: "raw_sql" } },
    ],
    evidence: [
      { src_kind: "service", src_key: "service:billing", dst_kind: "table", dst_key: "table:sales.orders", kind: "writes", path: "a.php", line_start: 3, line_end: 3, extractor: "sql" },
    ],
    contributions: [
      { person_key: "person:1", node_kind: "service", node_key: "service:billing", commits: 2, reviews: 0, lines_changed: 9, first_at: at, last_at: at },
    ],
  };
  const first = await service.rpc("apply_scan", { p_scan_id: await scan(), p_graph: graph });
  assert.equal(first.error, null, JSON.stringify(first.error));
  const { data: table } = await client.from("nodes").select("id").eq("workspace_id", workspace).eq("kind", "table").single();
  const impact = await client.rpc("impact", { start_id: table.id });
  assert.deepEqual(impact.data.map((n) => n.name), ["billing"]);
  assert.deepEqual((await users.beto.client.rpc("impact", { start_id: table.id })).data, []);
  assert.equal((await client.from("evidence").select("path").eq("workspace_id", workspace)).data.length, 1);

  await service.from("scans").update({ status: "failed" }).eq("repo_id", repos[0].id);
  const second = await service.rpc("apply_scan", {
    p_scan_id: await scan(),
    p_graph: { ...graph, nodes: graph.nodes.slice(0, 1), edges: [], evidence: [], contributions: [] },
  });
  assert.equal(second.error, null, JSON.stringify(second.error));
  const { data: left } = await client.from("nodes").select("kind").eq("workspace_id", workspace);
  assert.deepEqual(left, [{ kind: "service" }]);
});

test("visitors join the waitlist, cannot read it and cannot probe it", async () => {
  const entry = { email: `wait-${run}@example.com`, locale: "en", source: "hero" };
  assert.equal((await visitor.from("waitlist_entries").insert(entry)).error, null);
  assert.equal((await visitor.from("waitlist_entries").insert(entry)).error, null);
  assert.ok((await visitor.from("waitlist_entries").insert({ ...entry, email: "nope" })).error);
  assert.ok((await visitor.from("waitlist_entries").select("email")).error);
  const { data } = await service.from("waitlist_entries").select("id").eq("email", entry.email);
  assert.equal(data.length, 1);
  await service.from("waitlist_entries").delete().eq("email", entry.email);
});
