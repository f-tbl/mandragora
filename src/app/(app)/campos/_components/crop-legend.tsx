import { CROP_LABELS, CROPS } from "@/config/crops";
import { CROP_COLORS } from "./crop-colors";

export function CropSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="inline-block size-3 shrink-0 rounded-[3px] ring-1 ring-primary/30"
      style={{ backgroundColor: color }}
    />
  );
}

/** What each fill color on the map means. */
export function CropLegend({ className = "" }: { className?: string }) {
  const items = [
    ...CROPS.map((c) => ({ key: c, label: CROP_LABELS[c] })),
    { key: "none" as const, label: "Sin cultivo" },
  ];
  return (
    <ul
      aria-label="Colores del mapa por cultivo"
      className={`flex flex-wrap gap-x-4 gap-y-1.5 text-sm ${className}`}
    >
      {items.map((i) => (
        <li key={i.key} className="flex items-center gap-1.5">
          <CropSwatch color={CROP_COLORS[i.key]} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
