"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CROP_LABELS } from "@/config/crops";
import type { PublicField } from "@/models/field";
import { CROP_COLORS } from "./crop-colors";
import { CropLegend, CropSwatch } from "./crop-legend";
import { FieldsOverview } from "./fields-overview";

const ha = (n: number) =>
  `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ha`;

/** Map and list side by side on desktop, stacked on phones, hover-linked. */
export function FieldsBrowser({ fields }: { fields: PublicField[] }) {
  const [hot, setHot] = useState<string | null>(null);
  const total = fields.reduce((s, f) => s + f.areaHa, 0);

  return (
    <div className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex flex-col gap-3 lg:sticky lg:top-6 lg:h-[calc(100dvh-9.5rem)]">
        <FieldsOverview
          fields={fields}
          highlightId={hot}
          onFieldHover={setHot}
          className="h-[52vh] min-h-72 lg:h-auto lg:flex-1"
        />
        <CropLegend />
      </div>

      <section aria-labelledby="lista-campos" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="lista-campos" className="eyebrow">
            {fields.length} {fields.length === 1 ? "campo" : "campos"}
          </h2>
          <p className="font-mono text-sm text-muted-foreground">
            {ha(total)} en total
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {fields.map((f) => (
            <li key={f.id}>
              <Link
                href={`/campos/${f.id}`}
                onMouseEnter={() => setHot(f.id)}
                onMouseLeave={() => setHot(null)}
                onFocus={() => setHot(f.id)}
                onBlur={() => setHot(null)}
                className={`group flex min-h-16 items-center gap-3 rounded-xl border-2 bg-card px-4 py-3 text-base outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${hot === f.id ? "border-primary" : "border-border"}`}
              >
                <CropSwatch color={CROP_COLORS[f.crop ?? "none"]} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{f.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {f.crop ? CROP_LABELS[f.crop] : "Sin cultivo indicado"}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-sm">
                  {ha(f.areaHa)}
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
