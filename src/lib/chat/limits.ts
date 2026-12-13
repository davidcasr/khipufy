import "server-only";
import type { LanguageModelUsage } from "ai";
import { serviceClient } from "../backend";
import { costOf, RESERVE_USD } from "./model";

/** Questions a visitor of the demo can ask per day. Members only have the budget of their workspace. */
const DEMO_QUESTIONS_PER_DAY = 20;
const NO_LIMIT = 1_000_000;
/** App-wide Bedrock cap per month. The scanner applies the same one (functions/template.yaml). */
const globalCap = () => Number(process.env.BEDROCK_GLOBAL_BUDGET_USD ?? 30);

const KNOWN = ["question_limit_reached", "budget_reached"] as const;
export type LimitError = (typeof KNOWN)[number] | "unavailable";

export type Booking = { usageId: number; spend: (usage: LanguageModelUsage) => void; settle: () => Promise<void> };

/** Reserves the cost of an answer, or says which limit was reached. */
export async function bookQuestion(
  { workspaceId, demo, asker, modelId }: { workspaceId: string; demo: boolean; asker: string; modelId: string },
): Promise<{ booking: Booking; error: null } | { booking: null; error: LimitError }> {
  const admin = serviceClient();
  const { data, error } = await admin.rpc("start_question", {
    p_workspace_id: workspaceId,
    p_asker: asker,
    p_daily_limit: demo ? DEMO_QUESTIONS_PER_DAY : NO_LIMIT,
    p_global_cap: globalCap(),
    p_reserve: RESERVE_USD,
    p_model_id: modelId,
  });
  if (error) {
    const known = KNOWN.find((code) => error.message?.includes(code));
    if (!known) console.error("chat_booking_failed", error.code ?? error.name);
    return { booking: null, error: known ?? "unavailable" };
  }
  const total = { input: 0, output: 0, cost: 0 };
  let settled = false;
  return {
    error: null,
    booking: {
      usageId: data,
      spend(usage) {
        total.input += usage.inputTokens ?? 0;
        total.output += usage.outputTokens ?? 0;
        total.cost += costOf(usage);
      },
      /** Replaces the reserve with the real cost. If this fails the reserve stays: it counts high, never low. */
      async settle() {
        if (settled) return;
        settled = true;
        const saved = await admin.rpc("finish_question", {
          p_usage_id: data,
          p_input_tokens: total.input,
          p_output_tokens: total.output,
          p_cost_usd: Number(total.cost.toFixed(5)),
        });
        if (saved.error) console.error("chat_cost_not_saved", saved.error.code ?? saved.error.name);
        console.log(JSON.stringify({ event: "question_done", usageId: data, ...total }));
      },
    },
  };
}
