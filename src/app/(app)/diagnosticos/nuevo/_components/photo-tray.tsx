import { X } from "lucide-react";
import type { Photo } from "./chat-ui";

export function PhotoTray({
  photos,
  onRemove,
  disabled,
}: {
  photos: Photo[];
  onRemove: (p: Photo) => void;
  disabled?: boolean;
}) {
  if (!photos.length) return null;
  return (
    <ul className="flex gap-2 overflow-x-auto">
      {photos.map((p, i) => (
        <li key={p.url} className="relative shrink-0">
          {/* biome-ignore lint/performance/noImgElement: local blob preview, next/image can't optimize it */}
          <img
            src={p.url}
            alt={`Foto ${i + 1} para enviar`}
            className="size-16 rounded-lg object-cover"
          />
          <button
            type="button"
            onClick={() => onRemove(p)}
            disabled={disabled}
            className="absolute -top-1 -right-1 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground"
            aria-label={`Quitar foto ${i + 1}`}
          >
            <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
