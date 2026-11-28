import { useId } from "react";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import type { Crop } from "@/config/crops";
import {
  FIELD_LABELS,
  type FormField,
  fieldOptions,
  labelFor,
  SINGLE_CHOICE,
  values,
} from "@/config/form-options";

/** shadcn Combobox: multi-select with chips, or single select for one-value fields. */
export function FieldSelect({
  crop,
  field,
  value,
  onChange,
  disabled,
}: {
  crop: Crop;
  field: FormField;
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const anchor = useComboboxAnchor();
  const options = fieldOptions(crop, field);
  const label = (v: string) => labelFor(options, v);
  const list = (
    <ComboboxContent
      anchor={SINGLE_CHOICE.includes(field) ? undefined : anchor}
    >
      <ComboboxEmpty>Sin coincidencias.</ComboboxEmpty>
      <ComboboxList>
        {(v: string) => (
          <ComboboxItem key={v} value={v} className="min-h-11 text-base">
            {label(v)}
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  );

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-base font-semibold">
        {FIELD_LABELS[field]}
      </Label>
      {SINGLE_CHOICE.includes(field) ? (
        <Combobox
          items={values(options)}
          value={value[0] ?? null}
          onValueChange={(v) => onChange(v ? [v] : [])}
          itemToStringLabel={label}
          disabled={disabled}
        >
          <ComboboxInput
            id={id}
            placeholder="Elegir…"
            showClear
            disabled={disabled}
            className="h-12 text-base"
          />
          {list}
        </Combobox>
      ) : (
        <Combobox
          multiple
          items={values(options)}
          value={value}
          onValueChange={onChange}
          itemToStringLabel={label}
          disabled={disabled}
        >
          <ComboboxChips ref={anchor} className="min-h-12 text-base">
            <ComboboxValue>
              {(selected: string[]) => (
                <>
                  {selected.map((v) => (
                    <ComboboxChip key={v} className="h-8 text-sm">
                      {label(v)}
                    </ComboboxChip>
                  ))}
                  <ComboboxChipsInput
                    id={id}
                    placeholder={selected.length ? "" : "Elegir uno o más…"}
                    className="h-9"
                  />
                </>
              )}
            </ComboboxValue>
          </ComboboxChips>
          {list}
        </Combobox>
      )}
    </div>
  );
}
