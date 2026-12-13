// Fills the public demo workspace from cloned repos: node dev/seed-demo.mjs <folder with the repos> [org]
// Needs BACKEND_URL, AWS_REGION and credentials with amplifygen3:Connect on the backend branch.
// With BEDROCK_MODEL_ID it also writes the summaries, which spends money on Bedrock.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { adminClient, rows } from "../src/backend.mjs";
import { scanFolder } from "../src/local.mjs";
import { applyScan } from "../src/scan-repo.mjs";
import { summarizeScan } from "../src/summaries/index.mjs";
import { bedrockModel } from "../src/summaries/model.mjs";
import { backendStore } from "../src/summaries/store.mjs";

/** Added the license and the README to the published copies. Counting it would make old repos look active. */
const PUBLISHER = "Khipufy Demo";
const [root, org = "khipufy-demo"] = process.argv.slice(2);
const names = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);
const known = names.map((name) => `${org}/${name}`);
const credentials = fromNodeProviderChain();
const admin = adminClient(credentials);
const [demo] = rows(await admin.from("workspaces").select("id").eq("is_demo", true));
const ai = bedrockModel(process.env, credentials);
const readmeOf = (folder) => {
  const name = readdirSync(folder).find((file) => /^readme(\.(md|markdown|rst|txt))?$/i.test(file));
  return name && existsSync(join(folder, name)) ? readFileSync(join(folder, name), "utf8") : "";
};

for (const name of names) {
  const fullName = `${org}/${name}`;
  const repo = { workspace_id: demo.id, full_name: fullName };
  rows(await admin.from("repos").upsert(repo, { onConflict: "workspace_id,full_name", ignoreDuplicates: true }));
  const [{ id }] = rows(await admin.from("repos").select("id").match(repo));
  const [scan] = rows(
    await admin.from("scans").insert({ workspace_id: demo.id, repo_id: id, status: "running" }).select("id"),
  );
  const graph = scanFolder(join(root, name), fullName, known, PUBLISHER);
  console.log(name, await applyScan(admin, scan.id, graph));
  if (ai) {
    const paths = graph.evidence.map((e) => e.path);
    const store = backendStore(admin, demo.id);
    const readme = readmeOf(join(root, name));
    // As in scan-repo: the graph is saved, so a model that fails only leaves that repo without summaries.
    await summarizeScan({ store, ai, scanId: scan.id, fullName, graph, paths, readme }).then(
      (result) => console.log(name, result),
      (error) => console.error(name, "summary_failed", error.name),
    );
  }
}
