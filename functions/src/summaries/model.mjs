// The Bedrock model that writes summaries. Which one is a setting: BEDROCK_MODEL_ID takes a
// Claude inference profile (us.anthropic.*) or an Amazon Nova one (us.amazon.nova-*).
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";

/** USD per million tokens [input, output], through a US inference profile, from the AWS price list. */
const PRICES = {
  "claude-haiku-4-5": [1.1, 5.5],
  "nova-micro": [0.035, 0.14],
  "nova-lite": [0.06, 0.24],
  "nova-pro": [0.8, 3.2],
  "nova-premier": [2.5, 12.5],
};

/**
 * Prices change, so any other model needs BEDROCK_PRICE_INPUT and BEDROCK_PRICE_OUTPUT (USD per
 * million tokens). Without them the cost is counted high on purpose: the budget then stops
 * early instead of late.
 */
const UNKNOWN_PRICE = [15, 75];

export function priceOf(modelId, env = process.env) {
  const input = Number(env.BEDROCK_PRICE_INPUT);
  const output = Number(env.BEDROCK_PRICE_OUTPUT);
  if (input > 0 && output > 0) return [input, output];
  const known = Object.keys(PRICES).find((family) => modelId.includes(`.${family}`));
  return known ? PRICES[known] : UNKNOWN_PRICE;
}

export function costOf(modelId, { inputTokens = 0, outputTokens = 0 }, env = process.env) {
  const [input, output] = priceOf(modelId, env);
  return Number(((inputTokens * input + outputTokens * output) / 1e6).toFixed(5));
}

/**
 * The configured model, or null when summaries are off. Credentials come from the function's
 * role (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN): no API keys. The AI SDK
 * does not read AWS profiles, so a script that runs with one passes its own credentialProvider.
 */
export function bedrockModel(env = process.env, credentialProvider = undefined) {
  const modelId = env.BEDROCK_MODEL_ID?.trim();
  if (!modelId) return null;
  const bedrock = createAmazonBedrock({ region: env.BEDROCK_REGION || env.AWS_REGION, credentialProvider });
  return { model: bedrock(modelId), modelId };
}
