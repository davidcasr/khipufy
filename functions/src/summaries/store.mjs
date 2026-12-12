// The reads and writes summaries need, through the Data API as service_role.
import { rows } from "../backend.mjs";

/** App-wide Bedrock cap per month, on top of each workspace's own cap. */
const globalCap = () => Number(process.env.BEDROCK_GLOBAL_BUDGET_USD ?? 30);

export function backendStore(admin, workspaceId) {
  const call = async (fn, args) => rows(await admin.rpc(fn, args));
  return {
    budgetLeft: async () => Number(await call("model_budget_left", { p_workspace_id: workspaceId, p_global_cap: globalCap() })),
    knownFeatures: async () =>
      rows(await admin.from("nodes").select("key, name").eq("workspace_id", workspaceId).eq("kind", "feature")),
    saveRepo: (scanId, result) => call("apply_summaries", { p_scan_id: scanId, p_result: result }),
    saveFeatures: (scanId, result) => call("apply_feature_summaries", { p_scan_id: scanId, p_result: result }),
    async featureContext(keys) {
      const features = rows(
        await admin.from("nodes").select("id, key, name").eq("workspace_id", workspaceId).eq("kind", "feature").in("key", keys),
      );
      if (features.length === 0) return [];
      const links = rows(
        await admin
          .from("edges")
          .select("src_id, dst_id")
          .eq("workspace_id", workspaceId)
          .eq("kind", "implements")
          .in("dst_id", features.map((f) => f.id)),
      );
      const services = rows(
        await admin.from("nodes").select("id, name, summary").in("id", [...new Set(links.map((l) => l.src_id))]),
      );
      const byId = new Map(services.map((s) => [s.id, s]));
      return features.map((f) => ({
        key: f.key,
        name: f.name,
        services: links.filter((l) => l.dst_id === f.id).map((l) => byId.get(l.src_id)).filter(Boolean),
      }));
    },
  };
}
