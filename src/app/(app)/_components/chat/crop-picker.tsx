import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import { chip } from "./chat-ui";

export function CropPicker({
  crop,
  onChange,
  disabled,
}: {
  crop: Crop | null;
  onChange: (c: Crop) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className="mb-2 text-lg font-semibold">Cultivo</legend>
      <div className="grid grid-cols-4 gap-2">
        {CROPS.map((c) => (
          <label key={c} className={`${chip} justify-center px-2`}>
            <input
              type="radio"
              name="crop-choice"
              value={c}
              className="sr-only"
              checked={crop === c}
              onChange={() => onChange(c)}
            />
            {CROP_LABELS[c]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
