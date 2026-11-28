import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type {
  BetaMessageParam,
  BetaTextBlockParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { z } from "zod";
import type { UsageEntry } from "@/models/diagnosis";
import { anthropic, FALLBACK_BETA, MODEL, usageEntry } from "./client";

// Carries the usage so failed calls still count in the cost dashboard.
export class DiagnosisModelError extends Error {
  constructor(
    message: string,
    readonly usage?: UsageEntry,
  ) {
    super(message);
  }
}

/** One structured-output call; every stage of the pipeline goes through here. */
export async function runStructured<S extends z.ZodType>(
  schema: S,
  args: { system: BetaTextBlockParam[]; messages: BetaMessageParam[] },
): Promise<{ output: z.infer<S>; usage: UsageEntry }> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "high", format: betaZodOutputFormat(schema) },
    system: args.system,
    messages: args.messages,
  });

  const usage = usageEntry(response.usage);

  if (response.stop_reason === "refusal") {
    throw new DiagnosisModelError(
      `refusal (${response.stop_details?.category ?? "no category"})`,
      usage,
    );
  }
  if (response.stop_reason === "max_tokens") {
    throw new DiagnosisModelError("max_tokens reached", usage);
  }
  if (!response.parsed_output) {
    throw new DiagnosisModelError("structured output did not parse", usage);
  }
  return { output: response.parsed_output as z.infer<S>, usage };
}
