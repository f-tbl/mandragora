import type { FormField } from "@/config/form-options";

// Inputs rendered inside chat bubbles join the composer form through this id.
export const FORM_ID = "diagnosis-chat";
export const PHOTO_INPUT_ID = "diagnosis-chat-photo";

// Guided-form values chosen in the details panel or a question round, keyed by field.
export type Fields = Partial<Record<FormField, string[]>>;

export const chip =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-border bg-card px-4 text-base has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-default has-disabled:opacity-60";

export type Photo = { file: File; url: string };
export type UserMsg = { text?: string; photos: string[]; chips: string[] };
