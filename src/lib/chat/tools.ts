import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { basisText, relationText, summaryOf } from "@/components/app/ui";
import type { Dictionary, Locale } from "@/i18n";
import { rankNodes } from "../ask";
import { getGraph, getSharedTables, type Evidence, type Graph, type GraphNode } from "../graph";
import { CHANGES, getImpact } from "../impact";
import { getLayers, type Layers } from "../layers";
import { getFeature, getNodeView } from "../node";
import { findPerson, getExperts, getKnowledgeRisk, getPerson, plain, type Expert } from "../people";
import { buildPlan, whyOf } from "../plan";
import type { Scope } from "../scope";
import type { Context } from "./types";

/** Long lists cost tokens and the full screens already have them. */
const MAX_LINKS = 30;
const MAX_SUMMARY = 400;

const named = z.string().max(200).describe("Exact name of the node, as another tool returned it.");
/** "src/orders.ts:42 (SQL UPDATE)": the line and what the rule saw there. */
const files = (evidence: Evidence[]) => evidence.map((e) => (e.why ? `${e.label} (${e.why})` : e.label));
const day = (date: string | null) => date?.slice(0, 10) ?? null;
const personFacts = (p: Expert) => ({
  name: p.name,
  share_of_the_knowledge_about_it: Number(p.share.toFixed(2)),
  commits: p.commits,
  reviews: p.reviews,
  last_activity: day(p.lastAt),
  active: p.active,
  ...(p.owner ? { owners_contact: true } : {}),
});

function findNode(graph: Graph, name: string): GraphNode | null {
  const wanted = plain(name);
  const all = [...graph.nodes.values()];
  // A service and its feature can differ only in a hyphen: the exact name wins.
  return all.find((n) => n.name === name) ?? all.find((n) => plain(n.name) === wanted) ?? all.find((n) => plain(n.name.split(".").at(-1)!) === wanted) ?? null;
}

/**
 * The questions the model can ask the graph. They read with the client of the scope, so row level
 * security applies, and none of them writes.
 * @param publish receives everything read so far each time there is something new
 * @param layers also reads the first node looked up in its three layers, for the card under the answer
 */
export function graphTools(
  scope: Scope,
  app: Dictionary["app"],
  locale: Locale,
  publish: (context: Context) => void,
  { layers = true }: { layers?: boolean } = {},
) {
  const nodes = new Map<string, Context["nodes"][number]>();
  const sources = new Map<string, Context["sources"][number]>();
  let impactOf: Context["impact"] = null;
  let layersOf: Layers | null = null;
  let subject: string | null = null;
  const see = (...seen: { id: string; kind: GraphNode["kind"]; name: string }[]) => {
    for (const { id, kind, name } of seen) nodes.set(id, { id, kind, name });
  };
  const seePeople = (people: { id: string; name: string }[]) => see(...people.map((p) => ({ ...p, kind: "person" as const })));
  const cite = (from: string, to: string, evidence: Evidence[]) => {
    if (evidence.length) sources.set(`${from} ${to} ${files(evidence).join()}`, { from, to, evidence });
  };
  const done = <T>(answer: T) => {
    publish({ nodes: [...nodes.values()], sources: [...sources.values()], impact: impactOf, layers: layersOf });
    return answer;
  };
  const summary = (node: GraphNode) => summaryOf(node, locale)?.slice(0, MAX_SUMMARY) ?? null;

  /** Runs a lookup on a node, or says which names are close to the one the model wrote. */
  const onNode = async <T>(name: string, read: (node: GraphNode, graph: Graph) => Promise<T>) => {
    const graph = await getGraph(scope);
    const node = findNode(graph, name);
    if (node) {
      see(node);
      const answer = await read(node, graph);
      if (layers && subject === null) {
        subject = node.id;
        layersOf = await getLayers(scope, node.id);
      }
      return done(answer);
    }
    const similar = rankNodes(graph, plain(name)).slice(0, 5);
    return { error: "not_found", similar: similar.map(({ node }) => node.name) };
  };

  return {
    search_graph: tool({
      description: "Finds services, tables, queues, databases, externals, features and people by name or by what they do. Start here when the question does not give an exact name.",
      inputSchema: z.object({ words: z.string().max(200).describe("A few key words in English, without the whole question.") }),
      execute: async ({ words }) => {
        const graph = await getGraph(scope);
        const found = rankNodes(graph, plain(words)).slice(0, 8).map(({ node }) => node);
        const person = await findPerson(scope, plain(words));
        see(...found);
        if (person) seePeople([person]);
        return done({
          nodes: found.map((n) => ({ name: n.name, kind: n.kind, summary: summary(n)?.slice(0, 160) })),
          person: person?.name,
        });
      },
    }),

    overview: tool({
      description: "The whole company at a glance: every service and feature, the tables shared by several repositories and what depends on one person.",
      inputSchema: z.object({}),
      execute: async () => {
        const [graph, shared, risk] = await Promise.all([getGraph(scope), getSharedTables(scope), getKnowledgeRisk(scope)]);
        const names = (kind: GraphNode["kind"]) => {
          const all = [...graph.nodes.values()].filter((n) => n.kind === kind).slice(0, 60);
          see(...all);
          return all.map((n) => n.name);
        };
        const risky = risk.filter((r) => r.risk === "high").slice(0, 10);
        seePeople(risky.flatMap((r) => (r.mainPersonId && r.mainPerson ? [{ id: r.mainPersonId, name: r.mainPerson }] : [])));
        return done({
          repos: scope.repos.length,
          services: names("service"),
          tables: names("table"),
          queues: names("topic"),
          features: names("feature"),
          shared_tables: shared.slice(0, 15).map((t) => ({
            name: t.name,
            owner: t.owner,
            used_by: (graph.around.get(t.id) ?? [])
              .filter((e) => e.kind === "reads" || e.kind === "writes")
              .map((e) => `${graph.nodes.get(e.src)!.name} ${e.kind}${e.direct ? ", skips the owner" : ""}`),
          })),
          high_knowledge_risk: risky.map((r) => ({ name: r.name, knows_it_best: r.mainPerson, knows_it_best_active: r.mainActive, their_last_commit: day(r.mainLastAt), people_who_know_it: r.people, active_people: r.activePeople })),
        });
      },
    }),

    describe_node: tool({
      description: "What a service, table, queue, database, external or feature does, everything it connects to with file and line, and who knows it.",
      inputSchema: z.object({ name: named }),
      execute: ({ name }) =>
        onNode(name, async (node) => {
          if (node.kind === "feature") {
            const view = (await getFeature(scope, node.id))!;
            see(...view.services.map((s) => s.node), ...view.data.map((d) => d.node));
            seePeople(view.experts);
            return {
              name: node.name,
              kind: node.kind,
              domain: view.domain?.name,
              summary: summary(node),
              rules: node.summary.rules?.map((r) => r[locale] ?? r.en),
              services_in_call_order: view.services.map((s) => ({
                name: s.node.name,
                summary: summary(s.node),
                confidence: s.confidence,
                why: basisText(s.basis, app.evidence, locale),
              })),
              data: view.data.map((d) => ({ name: d.node.name, kind: d.node.kind, skips_the_owner: d.direct })),
              experts: view.experts.map(personFacts),
            };
          }
          const view = (await getNodeView(scope, node.id))!;
          const links = view.relations.slice(0, MAX_LINKS);
          see(...links.map((r) => r.other), ...view.features);
          seePeople(view.experts);
          for (const r of links) cite(node.name, r.other.name, r.evidence);
          return {
            name: node.name,
            kind: node.kind,
            repo: node.repo,
            language: node.language,
            summary: summary(node),
            connections: links.map((r) => ({
              relation: relationText(app, r.edge.kind, r.outgoing),
              with: r.other.name,
              kind: r.other.kind,
              confidence: r.edge.confidence,
              skips_the_owner: r.edge.direct === true || undefined,
              files: files(r.evidence),
            })),
            more_connections: view.relations.length - links.length || undefined,
            features: view.features.map((f) => f.name),
            experts: view.experts.map(personFacts),
          };
        }),
    }),

    analyze_impact: tool({
      description: "What breaks when a service, table, queue, database or external is renamed, removed or modified: services with file and line, features at stake, who to tell and the ordered change plan. Use it for every question about a change.",
      inputSchema: z.object({ name: named, change: z.enum(CHANGES) }),
      execute: ({ name, change }) =>
        onNode(name, async (node) => {
          const impact = (await getImpact(scope, node.id, change))!;
          const hits = impact.systems.slice(0, MAX_LINKS);
          impactOf = { id: node.id, name: node.name, change };
          see(...hits.map((h) => h.node), ...impact.data.map((h) => h.node), ...impact.features.map((h) => h.node));
          seePeople([...impact.contacts.map((c) => c.person), ...hits.flatMap((h) => h.contact ?? [])]);
          for (const h of hits) if (h.from) cite(h.node.name, h.from.name, h.evidence);
          return {
            changed: node.name,
            risk: impact.risk,
            owner: impact.owner && { service: impact.owner.system.name, person: impact.owner.person?.name, active: impact.owner.person?.active },
            services: hits.map((h) => ({
              name: h.node.name,
              result: h.severity === "check" ? "unsure, check by hand" : h.severity,
              why: whyOf(h, app, locale) || null,
              hops: h.depth,
              confidence: Number(h.confidence.toFixed(2)),
              skips_the_owner: h.edge?.direct === true || undefined,
              files: files(h.evidence),
              tell: h.contact && { name: h.contact.name, last_activity: day(h.contact.lastAt), active: h.contact.active },
            })),
            other_data_reached: impact.data.map((h) => h.node.name),
            features: impact.features.map((h) => h.node.name),
            tell_in_order: impact.contacts.map((c) => `${c.person.name} (${c.system}${c.person.active ? "" : `, no commits since ${c.person.lastAt.slice(0, 10)}`})`),
            plan: buildPlan(impact, change, app, locale).map((s) => (s.person ? `${s.text} [${s.person.name}]` : s.text)),
          };
        }),
    }),

    find_experts: tool({
      description: "Who knows a service, table, queue or feature best, from commits and reviews, and whether they are still active.",
      inputSchema: z.object({ name: named }),
      execute: ({ name }) =>
        onNode(name, async (node) => {
          const { experts, people } = await getExperts(scope, node.id, 5);
          seePeople(experts);
          return { name: node.name, people_who_worked_on_it: people, experts: experts.map((p) => ({ ...personFacts(p), through: p.via.slice(0, 5) })) };
        }),
    }),

    describe_person: tool({
      description: "What one person knows: the services they worked on and where they are the only active expert.",
      inputSchema: z.object({ name: z.string().max(200).describe("Full name of the person.") }),
      execute: async ({ name }) => {
        const found = await findPerson(scope, plain(name));
        const person = found && (await getPerson(scope, found.id));
        if (!person) return { error: "not_found" };
        const graph = await getGraph(scope);
        const areas = person.areas.slice(0, 15).flatMap((a) => {
          const node = graph.nodes.get(a.id);
          return node ? [{ ...a, node }] : [];
        });
        seePeople([person]);
        see(...areas.map((a) => a.node));
        return done({
          name: person.name,
          commits: person.commits,
          reviews: person.reviews,
          active: person.active,
          last_activity: day(person.lastAt),
          knows: areas.map((a) => ({
            name: a.node.name,
            share_of_the_knowledge_about_it: Number(a.share.toFixed(2)),
            last_activity: day(a.lastAt),
            someone_else_is_active_on_it: a.othersActive,
          })),
        });
      },
    }),
  };
}
