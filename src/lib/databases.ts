type Node = { id: string; kind: string; props?: { named?: boolean; engine?: string } | null };
type Edge = { id: string; src_id: string; dst_id: string; kind: string; confidence: number };

/**
 * A service that gets its connection from the environment only shows the engine: "postgresql". When every
 * table it touches is in one named database, that is the one it uses. Otherwise the engine stays.
 */
export function joinDatabases<N extends Node, E extends Edge>(nodes: N[], edges: E[]): { nodes: N[]; edges: E[] } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const isDatabase = (id: string) => byId.get(id)?.kind === "database";
  const engines = new Set(nodes.filter((n) => n.kind === "database" && n.props?.named === false).map((n) => n.id));
  if (engines.size === 0) return { nodes, edges };

  const homes = new Map<string, Set<string>>();
  for (const e of edges) {
    if (e.kind === "contains" && isDatabase(e.src_id) && !engines.has(e.src_id)) {
      homes.set(e.dst_id, (homes.get(e.dst_id) ?? new Set()).add(e.src_id));
    }
  }
  const tables = new Map<string, Set<string>>();
  for (const e of edges) {
    if (e.kind !== "reads" && e.kind !== "writes") continue;
    tables.set(e.src_id, (tables.get(e.src_id) ?? new Set()).add(e.dst_id));
  }
  /** The only named database behind the tables of a system, if there is exactly one. */
  const homeOf = (systemId: string, engine: string | undefined) => {
    const touched = [...(tables.get(systemId) ?? [])];
    const found = new Set(touched.flatMap((table) => [...(homes.get(table) ?? [])]));
    if (found.size !== 1 || !touched.every((table) => homes.has(table))) return null;
    const [home] = found;
    const other = byId.get(home)?.props?.engine;
    return engine && other && engine !== other ? null : home;
  };

  const linked = new Set(edges.map((e) => `${e.src_id} ${e.kind} ${e.dst_id}`));
  const joined = edges.flatMap((e) => {
    if (e.kind !== "uses" || !engines.has(e.dst_id)) return [e];
    const home = homeOf(e.src_id, byId.get(e.dst_id)?.props?.engine);
    if (!home) return [e];
    return linked.has(`${e.src_id} uses ${home}`) ? [] : [{ ...e, dst_id: home }];
  });
  const left = new Set(joined.flatMap((e) => [e.src_id, e.dst_id]));
  const had = new Set(edges.map((e) => e.dst_id));
  return { nodes: nodes.filter((n) => !engines.has(n.id) || !had.has(n.id) || left.has(n.id)), edges: joined };
}
