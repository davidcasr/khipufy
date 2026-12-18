import "server-only";
import { check, getGraph, inParts, MAX_ROWS, ownerOf, systemsBehind } from "./graph";
import { oncePerScope, type Scope } from "./scope";

export type Risk = "high" | "medium" | "low";
export type RiskRow = {
  id: string;
  kind: string;
  layer: string;
  name: string;
  busFactor: number | null;
  mainPersonId: string | null;
  mainPerson: string | null;
  mainActive: boolean;
  /** When the main person last worked on it, not when anyone did. */
  mainLastAt: string | null;
  people: number;
  activePeople: number;
  risk: Risk;
};
export type Expert = {
  id: string;
  name: string;
  score: number;
  /** Part of the knowledge of what was asked, from 0 to 1. */
  share: number;
  commits: number;
  reviews: number;
  lastAt: string;
  active: boolean;
  via: string[];
  /** The person Impact names for the owner of what was asked: they go first everywhere. */
  owner?: boolean;
};

const RISK_ORDER: Record<Risk, number> = { high: 0, medium: 1, low: 2 };

async function personNames({ client }: Scope, ids: string[]): Promise<Map<string, string>> {
  const rows = await inParts(ids, (part) => client.from("nodes").select("id, name").eq("kind", "person").in("id", part));
  return new Map(rows.map((p) => [p.id, p.name]));
}

/** Who holds the knowledge of each service and feature. The main person is ranked like rank() below, so every screen names the same one. */
export const getKnowledgeRisk = oncePerScope(async (scope: Scope): Promise<RiskRow[]> => {
  const rows = check(
    await scope.client
      .from("knowledge_risk")
      .select("node_id, kind, layer, name, bus_factor, main_person_id, main_active, main_last_at, people, active_people, risk")
      .eq("workspace_id", scope.workspaceId)
      .limit(MAX_ROWS),
  );
  const names = await personNames(scope, [...new Set(rows.map((r) => r.main_person_id).filter(Boolean))]);
  return rows
    .map((r) => ({
      id: r.node_id,
      kind: r.kind,
      layer: r.layer,
      name: r.name,
      busFactor: r.bus_factor,
      mainPersonId: names.has(r.main_person_id) ? r.main_person_id : null,
      mainPerson: names.get(r.main_person_id) ?? null,
      mainActive: Boolean(r.main_active),
      mainLastAt: r.main_last_at,
      people: r.people,
      activePeople: r.active_people,
      risk: r.risk as Risk,
    }))
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || a.name.localeCompare(b.name));
});

type Row = { node_id: string; person_id: string; commits: number; reviews: number; score: number; last_at: string; active: boolean };
const COLUMNS = "node_id, person_id, commits, reviews, score, last_at, active";

const readKnowledge = (scope: Scope, nodeIds: string[]): Promise<Row[]> =>
  inParts(nodeIds, (ids) => scope.client.from("expertise").select(COLUMNS).in("node_id", ids).limit(MAX_ROWS));

/** Same rule as the experts() function of the database: what each person knows, added up. */
function rank(rows: Row[], systemName: (id: string) => string): Omit<Expert, "name">[] {
  const total = rows.reduce((sum, r) => sum + r.score, 0);
  const people = new Map<string, Omit<Expert, "name">>();
  for (const r of rows) {
    const known = people.get(r.person_id) ?? {
      id: r.person_id, score: 0, share: 0, commits: 0, reviews: 0, lastAt: r.last_at, active: false, via: [],
    };
    known.score += r.score;
    known.commits += r.commits;
    known.reviews += r.reviews;
    known.active ||= r.active;
    if (r.last_at > known.lastAt) known.lastAt = r.last_at;
    known.via.push(systemName(r.node_id));
    people.set(r.person_id, known);
  }
  return [...people.values()]
    .map((p) => ({ ...p, share: total > 0 ? p.score / total : 0 }))
    .sort((a, b) => b.score - a.score || b.commits - a.commits || a.id.localeCompare(b.id));
}

/** Who knows a set of systems, best first. `people` counts everyone, not only the ones returned. */
async function expertsOn(scope: Scope, systemIds: string[], limit: number) {
  const { nodes } = await getGraph(scope);
  const ranked = rank(await readKnowledge(scope, systemIds), (id) => nodes.get(id)?.name ?? "");
  const top = ranked.slice(0, limit);
  const names = await personNames(scope, top.map((p) => p.id));
  return { people: ranked.length, experts: top.map((p) => ({ ...p, name: names.get(p.id) ?? "" })) as Expert[] };
}

/**
 * Who knows a node: a service directly, anything else through the services behind it.
 * The contact of its owner goes first, the same person Impact says to talk to, so no two screens disagree.
 */
export async function getExperts(scope: Scope, nodeId: string, limit = 8) {
  const graph = await getGraph(scope);
  const node = graph.nodes.get(nodeId);
  const owner = node ? ownerOf(graph, node) : null;
  const found = await expertsOn(scope, systemsBehind(graph, nodeId), limit);
  const contact = owner ? (await getContacts(scope, [owner.id])).get(owner.id) : undefined;
  if (!contact) return found;
  const listed = found.experts.find((e) => e.id === contact.id);
  const first: Expert = { ...(listed ?? contact), owner: true };
  return { ...found, experts: [first, ...found.experts.filter((e) => e.id !== contact.id)].slice(0, limit) };
}

/** Who to talk to about each system: whoever knows it best, and active people first. */
export async function getContacts(scope: Scope, systemIds: string[]): Promise<Map<string, Expert>> {
  const ids = [...new Set(systemIds)];
  const rows = await readKnowledge(scope, ids);
  const picked = ids.flatMap((id) => {
    const own = rank(rows.filter((r) => r.node_id === id), () => "");
    const best = own.find((p) => p.active) ?? own[0];
    return best ? [{ id, best }] : [];
  });
  const names = await personNames(scope, [...new Set(picked.map(({ best }) => best.id))]);
  return new Map(picked.map(({ id, best }) => [id, { ...best, name: names.get(best.id) ?? "" }]));
}

/** The people with the largest part of each system, for the people layer of the map. */
export async function getMainPeople(scope: Scope, perSystem: number) {
  const rows = check(
    await scope.client.from("expertise").select(COLUMNS).eq("workspace_id", scope.workspaceId).limit(MAX_ROWS),
  ) as Row[];
  const links = [...new Set(rows.map((r) => r.node_id))].flatMap((nodeId) =>
    rank(rows.filter((r) => r.node_id === nodeId), () => "")
      .slice(0, perSystem)
      .map((person) => ({ nodeId, ...person })),
  );
  const names = await personNames(scope, [...new Set(links.map((l) => l.id))]);
  return links.map((link) => ({ ...link, name: names.get(link.id) ?? "" }));
}

export type KnownArea = { id: string; share: number; commits: number; reviews: number; lastAt: string; active: boolean; onlyActive: boolean; othersActive: boolean };
export type Person = { id: string; name: string; commits: number; reviews: number; lastAt: string | null; active: boolean; areas: KnownArea[] };

export async function getPerson(scope: Scope, id: string): Promise<Person | null> {
  const [names, own] = await Promise.all([
    personNames(scope, [id]),
    scope.client.from("expertise").select(COLUMNS).eq("person_id", id).limit(MAX_ROWS),
  ]);
  const name = names.get(id);
  if (name === undefined) return null;
  const mine = check(own) as Row[];
  const everyone = await readKnowledge(scope, mine.map((r) => r.node_id));
  const areas = mine.map((r) => {
    const same = everyone.filter((other) => other.node_id === r.node_id);
    const total = same.reduce((sum, other) => sum + other.score, 0);
    const othersActive = same.some((other) => other.active && other.person_id !== id);
    return {
      id: r.node_id,
      share: total > 0 ? r.score / total : 0,
      commits: r.commits,
      reviews: r.reviews,
      lastAt: r.last_at,
      active: r.active,
      onlyActive: r.active && !othersActive,
      othersActive,
    };
  });
  const last = mine.map((r) => r.last_at).sort().at(-1) ?? null;
  return {
    id,
    name,
    commits: mine.reduce((sum, r) => sum + r.commits, 0),
    reviews: mine.reduce((sum, r) => sum + r.reviews, 0),
    lastAt: last,
    active: mine.some((r) => r.active),
    areas: areas.sort((a, b) => b.share - a.share),
  };
}

export const countPeople = oncePerScope(async ({ client, workspaceId }: Scope): Promise<number> => {
  const { count, error } = await client
    .from("nodes")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .eq("kind", "person");
  if (error) throw new Error(`Database read failed: ${error.code}`);
  return count ?? 0;
});

/** People whose full name appears in a text. */
export async function findPerson({ client, workspaceId }: Scope, text: string): Promise<{ id: string; name: string } | null> {
  const rows = check(
    await client.from("nodes").select("id, name").eq("workspace_id", workspaceId).eq("kind", "person").limit(MAX_ROWS),
  );
  const wanted = ` ${text} `;
  const match = rows
    .filter((p) => p.name.length > 3)
    .sort((a, b) => b.name.length - a.name.length)
    .find((p) => wanted.includes(` ${plain(p.name)} `));
  return match ? { id: match.id, name: match.name } : null;
}

/** "¿Café-API?" becomes "cafe api": names and questions are compared this way. */
export function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
