// Fills the public demo workspace from cloned repos: node dev/seed-demo.mjs <folder with the repos> [org]
// Needs BACKEND_URL, AWS_REGION and credentials with amplifygen3:Connect on the backend branch.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { adminClient, rows } from "../src/backend.mjs";
import { scanFolder } from "../src/local.mjs";
import { applyScan } from "../src/scan-repo.mjs";

const [root, org = "khipufy-demo"] = process.argv.slice(2);
const names = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);
const known = names.map((name) => `${org}/${name}`);
const admin = adminClient(fromNodeProviderChain());
const [demo] = rows(await admin.from("workspaces").select("id").eq("is_demo", true));

for (const name of names) {
  const fullName = `${org}/${name}`;
  const repo = { workspace_id: demo.id, full_name: fullName };
  rows(await admin.from("repos").upsert(repo, { onConflict: "workspace_id,full_name", ignoreDuplicates: true }));
  const [{ id }] = rows(await admin.from("repos").select("id").match(repo));
  const [scan] = rows(
    await admin.from("scans").insert({ workspace_id: demo.id, repo_id: id, status: "running" }).select("id"),
  );
  const graph = scanFolder(join(root, name), fullName, known);
  console.log(name, await applyScan(admin, scan.id, graph));
}
