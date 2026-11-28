export function ErrorAlert({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base font-medium text-destructive"
    >
      {error}
    </p>
  );
}
