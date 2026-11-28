import { Camera } from "lucide-react";
import type { Crop } from "@/config/crops";
import { FIELD_LABELS, type FormField } from "@/config/form-options";
import type { PendingRound } from "@/models/diagnosis";
import { BotBubble } from "./bot-bubble";
import { type Fields, PHOTO_INPUT_ID } from "./chat-ui";
import { Chips } from "./chips";
import { FieldSelect } from "./field-select";

export function RoundBubble({
  round,
  crop,
  active,
  disabled,
  fields,
  setField,
}: {
  round: PendingRound;
  crop: Crop;
  fields: Fields;
  setField: (f: FormField, v: string[]) => void;
  active: boolean;
  disabled: boolean;
}) {
  if (!active) {
    return (
      <BotBubble>
        <p>Te pedí algunos datos más:</p>
        <ul className="list-disc pl-5">
          {round.askFields.map((f) => (
            <li key={f}>{FIELD_LABELS[f]}</li>
          ))}
          {round.questions.map((q) => (
            <li key={q.question}>{q.question}</li>
          ))}
          {round.photoRequests.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </BotBubble>
    );
  }
  return (
    <BotBubble>
      <p className="font-medium">
        Para afinar el diagnóstico necesito algunos datos más. Responde lo que
        sepas.
      </p>
      {round.askFields.map((f) => (
        <FieldSelect
          key={f}
          crop={crop}
          field={f}
          value={fields[f] ?? []}
          onChange={(v) => setField(f, v)}
          disabled={disabled}
        />
      ))}
      {round.questions.map((q, i) => (
        <fieldset key={q.question} className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-semibold">{q.question}</legend>
          <Chips
            name={`q${i}`}
            type="radio"
            disabled={disabled}
            options={[
              ...q.options.map((o) => ({ value: o, label: o })),
              { value: "", label: "No sé" },
            ]}
          />
        </fieldset>
      ))}
      {round.photoRequests.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Fotos que ayudarían</p>
          <ul className="flex flex-col gap-2">
            {round.photoRequests.map((r) => (
              <li key={r} className="flex items-start gap-2">
                <Camera className="mt-0.5 size-5 shrink-0" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
          <label
            htmlFor={PHOTO_INPUT_ID}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary px-4 font-medium"
          >
            <Camera className="size-5" aria-hidden /> Agregar foto
          </label>
        </div>
      )}
      <p>Cuando termines, toca Enviar. También puedes saltear este paso.</p>
    </BotBubble>
  );
}
