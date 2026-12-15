import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { format, type Dictionary, type Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { ask, exampleNodes, findNamed, type Answer } from "@/lib/ask";
import { chatEnabled } from "@/lib/chat/model";
import { MAX_QUESTION } from "@/lib/chat/types";
import type { Demo } from "@/lib/demos";
import { getGraph, type Evidence, type GraphNode } from "@/lib/graph";
import { whyOf } from "@/lib/plan";
import { getLayers } from "@/lib/layers";
import { getScope } from "@/lib/scope";
import { Chat } from "../chat";
import { SEVERITY_TONE } from "./impact";
import { EvidenceList, first, LayersCard, hrefOf, NodeChips, PageHead, PersonRow, relationText, summaryOf, type Query } from "../ui";

type App = Dictionary["app"];
type Source = { name: string; evidence: Evidence[] };
type View = { body: React.ReactNode; sources: Source[]; paths: GraphNode[][] };

/** What fits in an answer. The full screens have the rest. */
const MAX_LINES = 6;

function readAnswer(answer: Answer, app: App, locale: Locale, base: string): View {
  const t = app.ask;
  switch (answer.type) {
    case "impact": {
      const { node, systems, features, contacts, unsure } = answer.impact;
      const count = (severity: string) => systems.filter((h) => h.severity === severity).length;
      const shown = systems.slice(0, MAX_LINES);
      return {
        sources: shown.map((h) => ({ name: h.node.name, evidence: h.evidence })),
        paths: [...systems.filter((h) => h.depth > 1), ...features].slice(0, 4).map((h) => h.path),
        body: (
          <>
            <p>
              {systems.length === 0
                ? format(t.impact.none, { name: node.name })
                : format(t.impact.breaks, { name: node.name, count: count("breaks"), likely: count("likely") })}
              {unsure > 0 && ` ${format(t.impact.check, { count: unsure })}`}
            </p>
            <ul className="answer-list">
              {shown.map((h) => (
                <li key={h.node.id}>
                  <span className={`dot ${SEVERITY_TONE[h.severity]}`} />
                  <span>
                    <Link href={hrefOf(base, h.node)} className="mono">
                      {h.node.name}
                    </Link>
                    <span className="hint">
                      {app.impact.severity[h.severity]} · {whyOf(h, app, locale)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`${base}/impact?change=rename&node=${node.id}`} className="btn">
              {t.impact.full}
            </Link>
            {contacts.length > 0 && (
              <>
                <p>{t.impact.tell}</p>
                <div className="people-chips">
                  {contacts.map(({ person, system }) => (
                    <PersonRow key={person.id} person={person} base={base} note={system} />
                  ))}
                </div>
              </>
            )}
          </>
        ),
      };
    }
    case "experts": {
      const [best, ...others] = answer.experts;
      const { name } = answer.node;
      return {
        sources: [],
        paths: [],
        body: best ? (
          <>
            <p>{format(t.experts.best, { person: best.name, name, commits: best.commits, reviews: best.reviews })}</p>
            {others.length > 0 && <p>{t.experts.others}</p>}
            <div className="people-chips">
              {(others.length ? others : [best]).map((p) => (
                <PersonRow key={p.id} person={p} base={base} note={format(app.person.stats, p)} />
              ))}
            </div>
            <Link href={`${base}/experts?node=${answer.node.id}`} className="btn">
              {app.common.expertsAll}
            </Link>
          </>
        ) : (
          <p>{format(t.experts.none, { name })}</p>
        ),
      };
    }
    case "feature": {
      const { node, services, data, experts } = answer.view;
      return {
        sources: [],
        paths: [],
        body: (
          <>
            <p>{summaryOf(node, locale) ?? app.common.noSummary}</p>
            <p>{t.explain.services}</p>
            <NodeChips nodes={services.map((s) => s.node)} base={base} />
            {data.length > 0 && (
              <>
                <p>{t.explain.data}</p>
                <NodeChips nodes={data.map((d) => ({ ...d.node, direct: d.direct }))} base={base} />
              </>
            )}
            {experts[0] && (
              <div className="people-chips">
                <PersonRow person={experts[0]} base={base} note={app.common.experts} />
              </div>
            )}
            <Link href={hrefOf(base, node)} className="btn">
              {format(t.explain.open, { name: node.name })}
            </Link>
          </>
        ),
      };
    }
    case "explain": {
      const { node, relations } = answer.view;
      const shown = relations.slice(0, MAX_LINES);
      return {
        sources: shown.map((r) => ({ name: r.other.name, evidence: r.evidence })),
        paths: [],
        body: (
          <>
            <p>{summaryOf(node, locale) ?? app.common.noSummary}</p>
            {shown.length > 0 && <p>{t.explain.links}</p>}
            <ul className="answer-list">
              {shown.map(({ edge, other, outgoing }) => (
                <li key={edge.id}>
                  <span className={`dot ${edge.direct ? "warning" : ""}`} />
                  <span>
                    {relationText(app, edge.kind, outgoing)}{" "}
                    <Link href={hrefOf(base, other)} className="mono">
                      {other.name}
                    </Link>
                    {edge.direct && <span className="hint">{app.common.direct}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <Link href={hrefOf(base, node)} className="btn">
              {format(t.explain.open, { name: node.name })}
            </Link>
          </>
        ),
      };
    }
    case "person":
      return {
        sources: [],
        paths: [],
        body: (
          <>
            <p>{format(t.person, { name: answer.person.name })}</p>
            <Link href={`${base}/node/${answer.person.id}`} className="btn">
              {t.personOpen}
            </Link>
          </>
        ),
      };
    case "unknown":
      return {
        sources: [],
        paths: [],
        body: (
          <>
            <p className="status">
              <span className="dot info" />
              {t.unknownTitle}
            </p>
            <p className="muted">{t.unknown}</p>
            {answer.suggestions.length > 0 && (
              <>
                <p>{t.suggestions}</p>
                <NodeChips nodes={answer.suggestions} base={base} />
              </>
            )}
          </>
        ),
      };
  }
}

/** The node an answer is about, to show it in the three layers. */
function subjectOf(answer: Answer): string | null {
  switch (answer.type) {
    case "impact":
      return answer.impact.node.id;
    case "experts":
      return answer.node.id;
    case "feature":
    case "explain":
      return answer.view.node.id;
    default:
      return null;
  }
}

export async function AskScreen({ demo, query }: { demo: Demo | false; query: Query }) {
  const scope = await getScope(demo);
  const [{ app }, locale] = await Promise.all([getText(), getLocale()]);
  const t = app.ask;
  const { base } = scope;
  const question = first(query.q)?.trim().slice(0, MAX_QUESTION);
  const named = question ? await findNamed(scope, question) : null;
  if (named) redirect(named.type === "node" ? hrefOf(base, named.node) : `${base}/node/${named.person.id}`);
  // Without a model, or when its limit is reached, the graph still answers on its own.
  const chat = chatEnabled && first(query.by) !== "graph";
  const answer = question && !chat ? await ask(scope, question) : null;
  const view = answer && readAnswer(answer, app, locale, base);
  const subject = answer && subjectOf(answer);
  const layers = subject ? await getLayers(scope, subject) : null;
  const examples = exampleNodes(await getGraph(scope));
  const suggestions = [
    examples.table && format(t.examples.impact, { name: examples.table.name }),
    examples.feature && format(t.examples.explain, { name: examples.feature.name }),
    examples.service && format(t.examples.experts, { name: examples.service.name }),
  ].filter((s) => s !== undefined);
  const suggested = (
    <ul className="chips">
      {suggestions.map((s) => (
        <li key={s}>
          <Link className="chip question" href={`${base}/ask?q=${encodeURIComponent(s)}`}>
            {s}
          </Link>
        </li>
      ))}
    </ul>
  );
  if (chat) {
    return (
      <Chat key={question ?? ""} demo={demo} base={base} question={question} text={t}>
        <PageHead title={t.title} lead={t.chat.lead} />
        {suggested}
      </Chat>
    );
  }
  const sources = view?.sources.filter((s) => s.evidence.length > 0) ?? [];

  return (
    <div className={view ? "with-aside" : "stack"}>
      <section className="stack talk">
        {view ? (
          <>
            <h1 className="question-bubble">{question}</h1>
            <div className="answer">
              <Logo size={28} />
              <div className="stack">
                {view.body}
                {layers && <LayersCard layers={layers} t={t.layers} base={base} />}
                <p className="hint">{t.note}</p>
              </div>
            </div>
          </>
        ) : (
          <PageHead title={t.title} lead={t.lead} />
        )}
        <Form action={`${base}/ask`} className="card composer">
          <input
            key={question}
            name="q"
            type="search"
            className="input"
            aria-label={t.label}
            placeholder={t.placeholder}
            maxLength={MAX_QUESTION}
            required
            autoComplete="off"
            autoFocus={!question}
          />
          <button className="btn primary">{t.submit}</button>
        </Form>
        {suggested}
      </section>
      {view && answer?.type !== "unknown" && (
        <aside className="stack">
          <section className="card pad">
            <h2 className="label">{t.sources}</h2>
            {sources.length === 0 && <p className="muted">{t.noSources}</p>}
            {sources.map(({ name, evidence }) => (
              <div key={name}>
                <p className="mono">{name}</p>
                <EvidenceList list={evidence} />
              </div>
            ))}
          </section>
          {view.paths.length > 0 && (
            <section className="card pad">
              <h2 className="label">{t.path}</h2>
              <ul className="evidence">
                {view.paths.map((path) => (
                  <li key={path.map((n) => n.id).join()} className="mono">
                    {path.map((n) => n.name).join(" ← ")}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      )}
    </div>
  );
}
