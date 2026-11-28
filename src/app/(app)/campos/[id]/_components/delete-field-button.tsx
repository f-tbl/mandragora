"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteField } from "../../actions";

/** Two taps instead of a browser confirm() dialog. */
export function DeleteFieldButton({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant={armed ? "destructive" : "outline"}
      className="h-12 text-base"
      disabled={pending}
      onClick={() =>
        armed ? startTransition(() => deleteField(id)) : setArmed(true)
      }
    >
      <Trash2 className="size-5" aria-hidden />
      {armed ? "Toca de nuevo para confirmar" : "Borrar campo"}
    </Button>
  );
}
