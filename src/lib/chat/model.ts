import "server-only";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { LanguageModelUsage } from "ai";

/** Set by the "khipufy_chat" Bedrock integration. Without it, questions are answered by walking the graph. */
const modelId = process.env.CHAT_BEDROCK_MODEL_ID?.trim();
export const chatEnabled = Boolean(modelId);

/** USD per million tokens [input, output] through a US inference profile, from the AWS price list. */
const PRICES: Record<string, [number, number]> = { "claude-sonnet-4-6": [3.3, 16.5] };
/** Any other model counts high on purpose: the budget then stops early instead of late. */
const UNKNOWN_PRICE: [number, number] = [15, 75];

const [INPUT, OUTPUT] = Object.entries(PRICES).find(([name]) => modelId?.includes(name))?.[1] ?? UNKNOWN_PRICE;
const CACHE_READ = 0.1 * INPUT;
const CACHE_WRITE = 1.25 * INPUT;

const usd = (tokens: number, price: number) => (tokens * price) / 1e6;

export function costOf({ inputTokens = 0, outputTokens = 0, inputTokenDetails }: LanguageModelUsage) {
  const read = inputTokenDetails?.cacheReadTokens ?? 0;
  const written = inputTokenDetails?.cacheWriteTokens ?? 0;
  return usd(inputTokens - read - written, INPUT) + usd(read, CACHE_READ) + usd(written, CACHE_WRITE) + usd(outputTokens, OUTPUT);
}

/** What a long answer costs: many lookups, each one read again by the next. */
export const RESERVE_USD = usd(40_000, INPUT) + usd(3_000, OUTPUT);

export function chatModel() {
  if (!modelId) throw new Error("The chat model is not configured");
  const bedrock = createAmazonBedrock({
    region: process.env.CHAT_BEDROCK_REGION ?? process.env.AWS_REGION,
    credentialProvider: fromNodeProviderChain(),
  });
  return { model: bedrock(modelId), modelId };
}
