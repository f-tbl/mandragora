import { Check, Loader2 } from "lucide-react";
import { BotBubble } from "./bot-bubble";

export function StepsBubble({ steps }: { steps: string[] }) {
  return (
    <BotBubble>
      <ol className="flex flex-col gap-2">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            {i < steps.length - 1 ? (
              <Check className="size-5 text-primary" aria-hidden />
            ) : (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            )}
            {s}
          </li>
        ))}
        {steps.length === 0 && (
          <li className="flex items-center gap-2">
            <Loader2 className="size-5 animate-spin" aria-hidden />
            Enviando…
          </li>
        )}
      </ol>
      <p>Puede tardar hasta un minuto.</p>
    </BotBubble>
  );
}
