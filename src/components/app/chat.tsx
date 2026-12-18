"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isToolUIPart } from "ai";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { format, type Dictionary } from "@/i18n";
import { MAX_QUESTION, type ChatMessage, type Context } from "@/lib/chat/types";
import type { Demo } from "@/lib/demos";
import { AnswerText } from "./answer-text";
import { EvidenceList, LayersCard } from "./ui";

type Text = Dictionary["app"]["ask"];
type Props = { demo: Demo | false; base: string; question?: string; text: Text; children?: React.ReactNode };

const EMPTY: Context = { nodes: [], sources: [], impact: null, layers: null };
const MAX_SOURCES = 8;
/** How close to the end of the page, in pixels, still counts as reading the end. */
const FOLLOW_MARGIN = 120;

/** The answer is what follows the last lookup. Anything before it only announces it. */
const textOf = ({ parts }: ChatMessage) =>
  parts
    .slice(parts.findLastIndex(isToolUIPart) + 1)
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n\n")
    .trim();
const contextOf = (message?: ChatMessage): Context =>
  message?.parts.flatMap((part) => (part.type === "data-context" ? [part.data] : [])).at(-1) ?? EMPTY;

/** Only the text travels back: the server reads the graph again for every question. */
const turnsOf = (messages: ChatMessage[]) =>
  messages.flatMap((message) => {
    const content = textOf(message);
    return content ? [{ role: message.role, content }] : [];
  });

/** The server answers an error with its code. A cut connection has none. */
function codeOf(error: Error): keyof Text["chat"]["errors"] {
  const code = error.message.match(/question_limit_reached|budget_reached|not_signed_in/)?.[0];
  return (code as keyof Text["chat"]["errors"] | undefined) ?? "unavailable";
}

/** What the answer rests on: the links whose two ends it names, and first the ones it quotes. */
function sourcesIn(text: string, { sources }: Context) {
  const said = text.toLowerCase();
  const named = (name: string) => said.includes(name.toLowerCase());
  const quoted = (source: Context["sources"][number]) => Number(source.evidence.some((e) => named(e.label)));
  return sources
    .filter((s) => named(s.from) && named(s.to))
    .sort((a, b) => quoted(b) - quoted(a))
    .slice(0, MAX_SOURCES);
}

/** Conversation about the graph. `children` is the head of the page, shown until something is asked. */
export function Chat({ demo, base, question, text, children }: Props) {
  const t = text.chat;
  const [draft, setDraft] = useState("");
  const [transport] = useState(
    () =>
      new DefaultChatTransport<ChatMessage>({
        api: "/api/ask",
        prepareSendMessagesRequest: ({ messages }) => ({ body: { demo, turns: turnsOf(messages) } }),
      }),
  );
  const { messages, sendMessage, status, stop, error } = useChat<ChatMessage>({ transport });
  const busy = status === "submitted" || status === "streaming";

  // The question of the address is asked once, also when React mounts twice in development.
  const asked = useRef(false);
  useEffect(() => {
    if (!question || asked.current) return;
    // Waits for the mount that stays: the first one is undone, and its request with it.
    const timer = setTimeout(() => {
      asked.current = true;
      void sendMessage({ text: question });
    });
    return () => clearTimeout(timer);
  }, [question, sendMessage]);

  // Follows the answer while it is written, unless the reader scrolled up to read something else.
  const following = useRef(true);
  useEffect(() => {
    const onScroll = () => {
      const { scrollY, innerHeight } = window;
      following.current = scrollY + innerHeight >= document.documentElement.scrollHeight - FOLLOW_MARGIN;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (busy && following.current) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [messages, busy]);

  const last = messages.at(-1);
  const answer = last?.role === "assistant" ? last : undefined;
  const sources = answer && !busy ? sourcesIn(textOf(answer), contextOf(answer)) : [];
  const lastQuestion = messages.findLast((m) => m.role === "user");
  const tool = answer?.parts.findLast(isToolUIPart)?.type.replace("tool-", "") as keyof Text["chat"]["steps"] | undefined;
  const waiting = (tool && t.steps[tool]) ?? t.thinking;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    setDraft("");
    following.current = true;
    void sendMessage({ text: content });
  }

  return (
    <div className={answer || busy ? "with-aside" : "stack"}>
      <section className="stack talk chat">
        {messages.length === 0 && children}
        {messages.map((message, i) => {
          const content = textOf(message);
          if (message.role === "user") {
            const Heading = i === 0 ? "h1" : "h2";
            return (
              <Heading key={message.id} className="question-bubble">
                {content}
              </Heading>
            );
          }
          if (!content) return null;
          const { impact, nodes, layers } = contextOf(message);
          const finished = message !== last || !busy;
          return (
            <div key={message.id} className="answer" aria-live="polite" aria-busy={!finished}>
              <Logo size={28} />
              <div className="stack">
                <AnswerText text={content} nodes={nodes} base={base} />
                {finished && layers && <LayersCard layers={layers} t={text.layers} base={base} />}
                {finished && impact && (
                  <Link href={`${base}/impact?change=${impact.change}&node=${impact.id}`} className="btn">
                    {format(t.plan, { name: impact.name })}
                  </Link>
                )}
                {finished && <p className="hint">{t.note}</p>}
              </div>
            </div>
          );
        })}
        {busy && (
          <p className="status muted" role="status">
            <span className="dot busy" />
            {waiting}
          </p>
        )}
        {error && !busy && (
          <div className="card pad stack" role="alert">
            <p className="status">
              <span className="dot warning" />
              {t.errors[codeOf(error)]}
            </p>
            {lastQuestion && (
              <div>
                <Link href={`${base}/ask?by=graph&q=${encodeURIComponent(textOf(lastQuestion))}`} className="btn">
                  {t.withoutModel}
                </Link>
              </div>
            )}
          </div>
        )}
        <form onSubmit={submit} className="card composer">
          <input
            name="q"
            type="text"
            className="input"
            aria-label={text.label}
            placeholder={messages.length ? t.followUp : text.placeholder}
            maxLength={MAX_QUESTION}
            autoComplete="off"
            autoFocus={!question}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          {busy ? (
            <button type="button" className="btn" onClick={() => void stop()}>
              {t.stop}
            </button>
          ) : (
            <button className="btn primary">{text.submit}</button>
          )}
        </form>
      </section>
      {(answer || busy) && (
        <aside className="stack">
          <section className="card pad">
            <h2 className="label">{text.sources}</h2>
            {sources.length === 0 && <p className="muted">{busy ? t.thinking : text.noSources}</p>}
            {sources.map(({ from, to, evidence }) => (
              <div key={`${from} ${to} ${evidence[0].label}`}>
                <p className="mono">
                  {from} · {to}
                </p>
                <EvidenceList list={evidence} />
              </div>
            ))}
          </section>
        </aside>
      )}
    </div>
  );
}
