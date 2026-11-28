"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="mt-2 h-12 w-full text-base"
    >
      {pending ? "Ingresando…" : "Ingresar"}
    </Button>
  );
}
