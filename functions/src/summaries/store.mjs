// The reads and writes summaries need, through the Data API as service_role.
import { inParts, rows } from "../backend.mjs";

/** App-wide Bedrock cap per month, on top of each workspace's own cap. */
const globalCap = () => Number(process.env.BEDROCK_GLOBAL_BUDGET_USD ?? 30);

const FACT_KINDS = ["reads", "writes", "calls", "publishes", "consumes"];
const MAX_LINKS = 20;

export function backendStore(admin, workspaceId) {
  const call = async (fn, args) => rows(await admin.rpc(fn, args));
  return {
    budgetLeft: async () => Number(await call("model_budget_left", { p_workspace_id: workspaceId, p_global_cap: globalCap() })),
    async known() {
      const all = rows(await admin.from("nodes").select("kind, key, name").eq("workspace_id", workspaceId).in("kind", ["feature", "domain"]));
      return { features: all.filter((n) => n.kind === "feature"), domains: all.filter((n) => n.kind === "domain") };
    },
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
      const services = await inParts([...new Set(links.map((l) => l.src_id))], (ids) =>
        admin.from("nodes").select("id, name, summary").in("id", ids),
      );
      // What each service reads, writes, calls and publishes: the facts behind the business rules.
      const facts = await inParts(services.map((s) => s.id), (ids) =>
        admin.from("edges").select("src_id, dst_id, kind").eq("workspace_id", workspaceId).in("kind", FACT_KINDS).in("src_id", ids),
      );
      // One service can touch more tables than fit in a request.
      const targets = await inParts([...new Set(facts.map((e) => e.dst_id))], (ids) => admin.from("nodes").select("id, name").in("id", ids));
      const names = new Map(targets.map((n) => [n.id, n.name]));
      const linksOf = (id) =>
        facts.filter((e) => e.src_id === id).map((e) => `${e.kind} ${names.get(e.dst_id)}`).sort().slice(0, MAX_LINKS);
      const byId = new Map(services.map((s) => [s.id, { ...s, links: linksOf(s.id) }]));
      return features.map((f) => ({
        key: f.key,
        name: f.name,
        services: links.filter((l) => l.dst_id === f.id).map((l) => byId.get(l.src_id)).filter(Boolean),
      }));
    },
  };
}
