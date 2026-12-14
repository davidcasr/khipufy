import { createHash } from "node:crypto";
import { createUIMessageStream, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream } from "ai";
import { headers } from "next/headers";
import { z } from "zod";
import { getLocale, getText } from "@/i18n/request";
import { getSession } from "@/lib/backend";
import { instructionsFor } from "@/lib/chat/instructions";
import { bookQuestion, type LimitError } from "@/lib/chat/limits";
import { chatEnabled, chatModel } from "@/lib/chat/model";
import { graphTools } from "@/lib/chat/tools";
import { MAX_QUESTION, type ChatMessage } from "@/lib/chat/types";
import { VIEWER_HEADER, visitorOf } from "@/lib/chat/visitor";
import { DEMOS } from "@/lib/demos";
import { getScope } from "@/lib/scope";

const MAX_STEPS = 6;
/** What the model remembers of the conversation. Older turns cost tokens and rarely matter. */
const MAX_TURNS = 7;

/** Only the text of the turns: what the tools returned is read again, never trusted from the browser. */
const Body = z.object({
  demo: z.enum(DEMOS).or(z.literal(false)),
  turns: z
    .array(
      z.discriminatedUnion("role", [
        z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(MAX_QUESTION) }),
        z.object({ role: z.literal("assistant"), content: z.string().trim().min(1).max(8000) }),
      ]),
    )
    .min(1)
    .max(60)
    .refine((turns) => turns.at(-1)?.role === "user"),
});

const STATUS: Record<LimitError, number> = { question_limit_reached: 429, budget_reached: 429, unavailable: 503 };
const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** A member is their account; a visitor of the demo, their address. The database only keeps a hash. */
async function askerOf(userId: string | undefined) {
  if (userId) return userId;
  return createHash("sha256").update(visitorOf((await headers()).get(VIEWER_HEADER))).digest("hex");
}

/** Answers a question by letting the model walk the graph, and streams the text with its sources. */
export async function POST(request: Request) {
  // A form on another site cannot send JSON, so it cannot spend someone's budget.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return refuse("bad_request", 415);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return refuse("bad_request", 400);
  if (!chatEnabled) return refuse("unavailable", 503);
  const { demo } = body.data;
  const session = demo ? null : await getSession();
  if (!demo && !session) return refuse("not_signed_in", 401);

  const [scope, { app }, locale] = await Promise.all([getScope(demo), getText(), getLocale()]);
  const { model, modelId } = chatModel();
  const { booking, error } = await bookQuestion({
    workspaceId: scope.workspaceId,
    demo: demo !== false,
    asker: await askerOf(session?.user.id),
    modelId,
  });
  if (error) return refuse(error, STATUS[error]);

  const recent = body.data.turns.slice(-MAX_TURNS);
  const messages = recent.slice(recent.findIndex((turn) => turn.role === "user"));
  const stream = createUIMessageStream<ChatMessage>({
    execute({ writer }) {
      const result = streamText({
        model,
        // Cached together with the tools: each lookup sends both again.
        instructions: {
          role: "system",
          content: instructionsFor(scope.name, locale),
          providerOptions: { bedrock: { cachePoint: { type: "default" } } },
        },
        messages,
        tools: graphTools(scope, app, locale, (data) => writer.write({ type: "data-context", id: "context", data })),
        // The last step has no tools, so it always ends with an answer.
        stopWhen: isStepCount(MAX_STEPS),
        prepareStep: ({ stepNumber }) => (stepNumber === MAX_STEPS - 1 ? { toolChoice: "none" } : {}),
        maxOutputTokens: 1200,
        temperature: 0,
        maxRetries: 1,
        onStepEnd: ({ usage }) => booking.spend(usage),
        onEnd: () => booking.settle(),
        onError: async ({ error: cause }) => {
          // Only the name: a message could quote the question or the graph.
          console.error("chat_failed", cause instanceof Error ? cause.name : "unknown");
          await booking.settle();
        },
      });
      // Reads to the end even when the visitor leaves, so the real cost is always saved.
      void result.consumeStream();
      writer.merge(toUIMessageStream({ stream: result.stream, sendReasoning: false, onError: () => "unavailable" }));
    },
    onError: () => "unavailable",
  });
  return createUIMessageStreamResponse({ stream });
}
