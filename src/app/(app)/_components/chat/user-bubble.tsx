import type { UserMsg } from "./chat-ui";

export function UserBubble({ text, photos, chips }: UserMsg) {
  return (
    <div className="flex max-w-[85%] flex-col sm:max-w-[70%] gap-2 self-end rounded-2xl rounded-br-sm bg-primary p-3 text-base text-primary-foreground">
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-1">
          {photos.map((url, i) => (
            <li key={url}>
              {/* biome-ignore lint/performance/noImgElement: local blob preview, next/image can't optimize it */}
              <img
                src={url}
                alt={`Foto ${i + 1} enviada`}
                className="aspect-square w-full rounded-lg object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      {text && <p className="whitespace-pre-wrap">{text}</p>}
      {chips.length > 0 && <p>{chips.join(" · ")}</p>}
    </div>
  );
}
