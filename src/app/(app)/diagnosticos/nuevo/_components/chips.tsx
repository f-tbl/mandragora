import type { Option } from "@/config/form-options";
import { chip, FORM_ID } from "./chat-ui";

export function Chips({
  name,
  options,
  type = "checkbox",
  disabled,
}: {
  name: string;
  options: Option[];
  type?: "checkbox" | "radio";
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.value} className={chip}>
          <input
            type={type}
            name={name}
            value={o.value}
            form={FORM_ID}
            disabled={disabled}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
