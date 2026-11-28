"use client";

import { useRouter } from "next/navigation";
import type { PublicField } from "@/models/field";
import { FieldMap } from "./field-map";

/** All the role's fields; tapping one opens its profile. */
export function FieldsOverview({
  fields,
  highlightId,
  onFieldHover,
  className,
}: {
  fields: PublicField[];
  highlightId?: string | null;
  onFieldHover?: (id: string | null) => void;
  className?: string;
}) {
  const router = useRouter();
  return (
    <FieldMap
      fields={fields}
      highlightId={highlightId}
      onFieldHover={onFieldHover}
      onFieldClick={(id) => router.push(`/campos/${id}`)}
      className={className}
    />
  );
}
