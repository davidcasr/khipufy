import type { UIMessage } from "ai";
import type { Evidence, NodeKind } from "../graph";

/** What the answer was built from, sent next to its text. Names in the text become links with it. */
export type Context = {
  nodes: { id: string; kind: NodeKind; name: string }[];
  sources: { from: string; to: string; evidence: Evidence[] }[];
  /** The change the answer talks about, to open its full analysis. */
  impact: { id: string; name: string; change: string } | null;
};
export type ChatMessage = UIMessage<never, { context: Context }>;

export const MAX_QUESTION = 500;
