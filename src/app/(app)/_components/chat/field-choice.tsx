import { Tractor } from "lucide-react";
import Link from "next/link";
import { useId } from "react";

export type FieldOption = { id: string; name: string };

/**
 * Which field the diagnosis belongs to (SPEC §6.1). "auto" lets the server pick
 * the field the GPS falls in, so the browser never needs field geometry here.
 */
export function FieldChoice({
  fields,
  value,
  onChange,
  disabled,
}: {
  fields: FieldOption[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold">
        Campo
      </label>
      {fields.length ? (
        <>
          <select
            id={id}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            className="h-12 w-full rounded-lg border-2 border-input bg-background px-3 text-base"
          >
            <option value="auto">Detectar con la ubicación</option>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="none">Sin campo</option>
          </select>
          <p className="text-sm text-muted-foreground">
            Lo diagnosticado antes en el campo y en los campos vecinos se suma
            como factor de riesgo.
          </p>
        </>
      ) : (
        <p className="flex items-center gap-2 text-base">
          <Tractor className="size-5 shrink-0" aria-hidden />
          <span>
            No tienes campos marcados.{" "}
            <Link href="/campos/nuevo" className="underline">
              Marcar un campo
            </Link>
          </span>
        </p>
      )}
    </div>
  );
}
