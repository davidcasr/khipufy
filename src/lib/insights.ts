import "server-only";
import { cache } from "react";
import { getGraph, getSharedTables, isSystem, type GraphNode } from "./graph";
import { getKnowledgeRisk } from "./people";
import type { Scope } from "./scope";

/** What is worth knowing without asking. The screens turn each one into a sentence. */
export type Insight =
  | { type: "direct"; id: string; name: string; count: number; detail: string; writes: boolean }
  | { type: "no_owner"; id: string; name: string; count: number; detail: string }
  | { type: "risk"; id: string; name: string; person: string | null; gone: boolean }
  | { type: "hub"; id: string; name: string; count: number; detail: string }
  | { type: "unsure"; count: number }
  | { type: "failed"; name: string };

export const getInsights = cache(async (scope: Scope): Promise<Insight[]> => {
  const [graph, shared, risk] = await Promise.all([getGraph(scope), getSharedTables(scope), getKnowledgeRisk(scope)]);
  const found: Insight[] = [];
  for (const table of shared.filter((t) => t.state === "direct").slice(0, 2)) {
    const edges = (graph.around.get(table.id) ?? []).filter((e) => e.direct);
    const names = [...new Set(edges.map((e) => graph.nodes.get(e.src)!.name))];
    found.push({
      type: "direct", id: table.id, name: table.name, count: names.length, detail: names.join(", "),
      writes: edges.some((e) => e.kind === "writes"),
    });
  }
  for (const table of shared.filter((t) => t.state === "no_owner").slice(0, 2)) {
    const users = (graph.around.get(table.id) ?? []).filter((e) => e.kind === "reads" || e.kind === "writes");
    const names = [...new Set(users.map((e) => graph.nodes.get(e.src)!.name))];
    found.push({ type: "no_owner", id: table.id, name: table.name, count: names.length, detail: names.join(", ") });
  }
  for (const row of risk.filter((r) => r.risk === "high" && r.layer === "system").slice(0, 2)) {
    found.push({ type: "risk", id: row.id, name: row.name, person: row.mainPerson, gone: !row.mainActive });
  }
  const callers = new Map<GraphNode, Set<string>>();
  for (const edge of graph.edges.filter((e) => e.kind === "calls")) {
    const called = graph.nodes.get(edge.dst)!;
    callers.set(called, (callers.get(called) ?? new Set()).add(graph.nodes.get(edge.src)!.name));
  }
  const hub = [...callers].filter(([node]) => isSystem(node)).sort((a, b) => b[1].size - a[1].size)[0];
  if (hub && hub[1].size > 1) {
    found.push({ type: "hub", id: hub[0].id, name: hub[0].name, count: hub[1].size, detail: [...hub[1]].join(", ") });
  }
  const unsure = graph.edges.filter((e) => e.confidence < 0.6).length;
  if (unsure > 0) found.push({ type: "unsure", count: unsure });
  for (const repo of scope.repos.filter((r) => r.status === "failed").slice(0, 2)) found.push({ type: "failed", name: repo.name });
  return found;
});
