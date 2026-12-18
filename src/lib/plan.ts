import { listOf, relationText, shortList } from "@/components/app/ui";
import { format, type Dictionary, type Locale } from "@/i18n";
import type { Evidence } from "./graph";
import type { Change, Hit, Impact } from "./impact";

type App = Dictionary["app"];
export type PlanStep = {
  text: string;
  /** Who to tell before taking the step. */
  person: { id: string; name: string; active: boolean; lastAt: string } | null;
  evidence: Evidence[];
};

/** For the middle of a sentence. Names keep their case. */
const lowerFirst = (text: string) => text.replace(/^./, (letter) => letter.toLowerCase());

/** "Reads and writes to accounting.order": the link that carries the change to this service. */
export function whyOf(hit: Hit, app: App, locale: Locale) {
  if (!hit.edge || !hit.from) return "";
  const links = hit.edges.map((e, i) => {
    const text = relationText(app, e.kind, e.src === hit.node.id);
    return i === 0 ? text : lowerFirst(text);
  });
  return `${listOf(links, locale)} ${hit.from.name}`;
}


/** Closest to the change first. At the same distance, what breaks before what may break. */
const inOrder = (a: Hit, b: Hit) => a.depth - b.depth || b.confidence - a.confidence || a.node.name.localeCompare(b.node.name);

/**
 * The order that breaks nothing: agree, make the old and the new work together, move each service,
 * test, and only then take the old away.
 */
export function buildPlan(impact: Impact, change: Change, app: App, locale: Locale): PlanStep[] {
  const t = app.impact.plan;
  const { node, owner, features } = impact;
  const { name } = node;
  const step = (text: string, hit?: Hit): PlanStep => ({ text, person: hit?.contact ?? null, evidence: hit?.evidence ?? [] });
  const systems = impact.systems.filter((h) => h.node.id !== node.id).sort(inOrder);
  const sure = systems.filter((h) => h.severity !== "check");
  const line = (text: string) => (hit: Hit) => step(format(text, { system: hit.node.name, why: lowerFirst(whyOf(hit, app, locale)) }), hit);
  const agree = !owner ? t.noOwner : owner.system.id === node.id ? t.self : t.agree;
  return [
    { text: format(agree, { name, system: owner?.system.name }), person: owner?.person ?? null, evidence: [] },
    step(format(t.prepare[change], { name })),
    ...sure.filter((h) => h.depth === 1).map(line(t.update)),
    ...systems.filter((h) => h.severity === "check").map(line(t.check)),
    ...sure.filter((h) => h.depth > 1).map(line(t.test)),
    ...(features.length ? [step(format(t.features, { features: shortList(features.map((h) => h.node.name), 5, locale, app.impact.more) }))] : []),
    step(format(t.finish[change], { name })),
  ];
}

/** The plan as a Markdown checklist, to paste in Slack, Jira or a pull request. */
export function planText(impact: Impact, change: Change, steps: PlanStep[], app: App) {
  const t = app.impact;
  const lines = steps.map(({ text, person, evidence }) => {
    const tell = person ? ` ${format(t.plan.tell, { person: person.active ? person.name : `${person.name} (${app.common.inactive})` })}` : "";
    const files = evidence.length ? ` (${evidence.map((e) => e.label).join(", ")})` : "";
    return `- [ ] ${text}${tell}${files}`;
  });
  return [`${t.plan.title}: ${t.changes[change]} ${impact.node.name}`, t.risk[impact.risk], "", ...lines].join("\n");
}
