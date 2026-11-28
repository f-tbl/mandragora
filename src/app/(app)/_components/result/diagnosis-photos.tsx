export function DiagnosisPhotos({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {ids.map((id, i) => (
        <li key={id}>
          {/* biome-ignore lint/performance/noImgElement: private, session-gated photo; next/image would cache it server-side */}
          <img
            src={`/api/photos/${id}`}
            alt={`Foto ${i + 1} del diagnóstico`}
            className="aspect-square w-full rounded-lg object-cover"
          />
        </li>
      ))}
    </ul>
  );
}
