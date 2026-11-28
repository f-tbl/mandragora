import { useId } from "react";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";

export function CropPicker({
  crop,
  onChange,
  disabled,
}: {
  crop: Crop | null;
  onChange: (c: Crop) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold">
        Cultivo
      </label>
      <select
        id={id}
        value={crop ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as Crop)}
        className="h-12 w-full rounded-lg border-2 border-input bg-background px-3 text-base"
      >
        {!crop && (
          <option value="" disabled>
            Elegir…
          </option>
        )}
        {CROPS.map((c) => (
          <option key={c} value={c}>
            {CROP_LABELS[c]}
          </option>
        ))}
      </select>
    </div>
  );
}
