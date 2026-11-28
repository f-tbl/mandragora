export function Disclaimer({ text }: { text: string }) {
  return (
    <p
      role="note"
      className="rounded-lg border-2 border-primary bg-card p-4 text-base font-medium"
    >
      {text}
    </p>
  );
}
