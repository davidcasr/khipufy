// Scans one repo: one execution per repo, so a slow or broken one does not hold the others.
import { failScan } from "./api.mjs";
import { rows } from "./backend.mjs";
import { codeOf, KnownError } from "./errors.mjs";
import * as github from "./github.mjs";
import { fitPayload, scanRepo } from "./scanner/index.mjs";
import { summarizeScan } from "./summaries/index.mjs";
import { backendStore } from "./summaries/store.mjs";

/** The Data API answers 503 at times to large bodies: the call is safe to repeat. */
export async function applyScan(admin, scanId, graph) {
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await admin.rpc("apply_scan", { p_scan_id: scanId, p_graph: fitPayload(graph) });
    if (!error) return data;
    console.error("apply_scan_failed", attempt, error.code ?? error.name);
    if (attempt === 4) throw new KnownError("save_failed");
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
}

/**
 * @param {object} deps
 * @param {{model: object, modelId: string} | null} [deps.ai] model for summaries; null turns them off
 */
export function createScanner({ tokens, admin, ai = null }) {
  return async function handler({ scanId, workspaceId, repoId, fullName }) {
    const database = admin();
    const started = Date.now();
    try {
      const taken = rows(
        await database.from("scans").update({ status: "running" }).eq("id", scanId).eq("status", "queued").select("id"),
      );
      if (taken.length === 0) return;
      const token = await tokens.read(workspaceId);
      const { commitSha, files, readme } = await github.readFiles(token, fullName);
      const [commits, reviews, repos] = await Promise.all([
        github.readCommits(token, fullName, commitSha),
        // Without the pull requests permission the scan still has files and commits.
        github.readReviews(token, fullName).catch(() => []),
        database.from("repos").select("full_name").eq("workspace_id", workspaceId).then(rows),
      ]);
      const graph = scanRepo({ fullName, commitSha, files, commits, reviews, knownRepos: repos.map((r) => r.full_name) });
      await applyScan(database, scanId, graph);
      console.log(
        JSON.stringify({ event: "scan_done", scanId, files: files.length, nodes: graph.nodes.length, edges: graph.edges.length, ms: Date.now() - started }),
      );
      // The scan is saved: a model failure from here on leaves the graph of the rules in place.
      try {
        const paths = files.map((file) => file.path);
        await summarizeScan({ store: backendStore(database, workspaceId), ai, scanId, fullName, graph, paths, readme });
      } catch (error) {
        console.error("summary_failed", scanId, error.name);
      }
    } catch (error) {
      console.error("scan_failed", scanId, codeOf(error), error.name);
      await failScan(database, { scanId, repoId }, codeOf(error));
    }
  };
}
