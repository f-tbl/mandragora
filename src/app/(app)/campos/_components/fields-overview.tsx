"use client";

import { useRouter } from "next/navigation";
import type { PublicField } from "@/models/field";
import { FieldMap } from "./field-map";

/** All the role's fields; tapping one opens its profile. */
export function FieldsOverview({
  fields,
  className,
}: {
  fields: PublicField[];
  className?: string;
}) {
  const router = useRouter();
  return (
    <FieldMap
      fields={fields}
      onFieldClick={(id) => router.push(`/campos/${id}`)}
      className={className}
    />
  );
}
