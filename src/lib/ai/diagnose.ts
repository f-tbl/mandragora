import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type {
  BetaMessageParam,
  BetaTextBlockParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import {
  type DiagnosisOutput,
  lastRoundOutputSchema,
  openRoundOutputSchema,
  type UsageEntry,
} from "@/models/diagnosis";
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

export async function runDiagnosisModel(args: {
  system: BetaTextBlockParam[];
  messages: BetaMessageParam[];
  lastRound: boolean;
}): Promise<{ output: DiagnosisOutput; usage: UsageEntry }> {
  const schema = args.lastRound ? lastRoundOutputSchema : openRoundOutputSchema;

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
  return { output: response.parsed_output.outcome, usage };
}
