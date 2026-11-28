import Anthropic from "@anthropic-ai/sdk";
import { aiEnv } from "@/lib/env";

export const MODEL = "claude-opus-5-5";
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

// USD per million tokens for claude-opus-5-5. Cache writes (5 min TTL) cost 1.25x input.
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };

let client: Anthropic | undefined;

// The only place that builds the SDK client, so tests can mock this module.
export function anthropic(): Anthropic {
  client ??= new Anthropic({ apiKey: aiEnv().ANTHROPIC_API_KEY });
  return client;
}

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

export function usageEntry(u: Usage) {
  const cacheReadTokens = u.cache_read_input_tokens ?? 0;
  const cacheWriteTokens = u.cache_creation_input_tokens ?? 0;
  const costUsd =
    (u.input_tokens * PRICE.input +
      u.output_tokens * PRICE.output +
      cacheReadTokens * PRICE.cacheRead +
      cacheWriteTokens * PRICE.cacheWrite) /
    1_000_000;
  return {
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens,
    cacheWriteTokens,
    costUsd,
  };
}
