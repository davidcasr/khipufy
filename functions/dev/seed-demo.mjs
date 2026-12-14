// Fills a public demo workspace from cloned repos: node dev/seed-demo.mjs <folder with the repos> [org] [slug]
// Needs BACKEND_URL, AWS_REGION and credentials with amplifygen3:Connect on the backend branch.
// With BEDROCK_MODEL_ID it also writes the summaries, which spends money on Bedrock.
// RESET_FEATURES=1 first removes the features and domains of that demo, so names from an older model don't stay.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { adminClient, rows } from "../src/backend.mjs";
import { listFiles, scanFolder } from "../src/local.mjs";
import { applyScan } from "../src/scan-repo.mjs";
import { summarizeScan } from "../src/summaries/index.mjs";
import { bedrockModel } from "../src/summaries/model.mjs";
import { backendStore } from "../src/summaries/store.mjs";

/** Added the license and the README to the published copies. Counting it would make old repos look active. */
const PUBLISHER = "Khipufy Demo";
const [root, org = "khipufy-demo", slug = "demo"] = process.argv.slice(2);
const names = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);
const known = names.map((name) => `${org}/${name}`);
const credentials = fromNodeProviderChain();
const admin = adminClient(credentials);
/** The other demos are created here and not in a migration, so an environment only has the ones it was given. */
const EXTRA_DEMOS = { "demo-bank": "River Bank" };
const findDemo = async () => rows(await admin.from("workspaces").select("id").match({ is_demo: true, slug }))[0];
if (EXTRA_DEMOS[slug] && !(await findDemo())) {
  const limits = { max_repos: 20, max_scans_per_repo_day: 20 };
  rows(await admin.from("workspaces").insert({ name: EXTRA_DEMOS[slug], slug, is_demo: true, created_by: null, ...limits }).select("id"));
}
const demo = await findDemo();
if (!demo) throw new Error(`There is no demo called ${slug}`);
const ai = bedrockModel(process.env, credentials);
const readmeOf = (folder) => {
  const name = readdirSync(folder).find((file) => /^readme(\.(md|markdown|rst|txt))?$/i.test(file));
  return name && existsSync(join(folder, name)) ? readFileSync(join(folder, name), "utf8") : "";
};

if (process.env.RESET_FEATURES && !ai) throw new Error("RESET_FEATURES needs BEDROCK_MODEL_ID: without it the demo would stay without features");
if (process.env.RESET_FEATURES) {
  rows(await admin.from("nodes").delete().eq("workspace_id", demo.id).in("kind", ["feature", "domain"]).select("id"));
}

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
    const paths = listFiles(join(root, name));
    const store = backendStore(admin, demo.id);
    const readme = readmeOf(join(root, name));
    // As in scan-repo: the graph is saved, so a model that fails only leaves that repo without summaries.
    await summarizeScan({ store, ai, scanId: scan.id, fullName, graph, paths, readme }).then(
      (result) => console.log(name, result),
      (error) => console.error(name, "summary_failed", error.name),
    );
  }
}
