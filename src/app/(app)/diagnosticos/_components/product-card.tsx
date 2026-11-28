import { AlertTriangle, ExternalLink } from "lucide-react";
import type { ResultProduct } from "@/models/diagnosis";

const UNVERIFIED_WARNING: Record<
  ResultProduct["verificationStatus"],
  string | null
> = {
  verified: null,
  mismatch:
    "La información de este producto no coincide con el registro oficial. Revisa el marbete antes de aplicar.",
  not_found:
    "No pudimos verificar este producto en fuentes oficiales. Revisa el marbete antes de aplicar.",
  pending:
    "Este producto todavía no fue verificado. Revisa el marbete antes de aplicar.",
};

export function ProductCard({
  p,
  technical,
}: {
  p: ResultProduct;
  technical: boolean;
}) {
  const warning = UNVERIFIED_WARNING[p.verificationStatus];
  return (
    <li className="flex flex-col gap-2 rounded-lg border-2 border-border bg-card p-4">
      <p className="text-lg font-semibold">{p.commercialName}</p>
      <p className="text-base">
        Dosis registrada:{" "}
        <strong>
          {p.dose} {p.unit}
        </strong>
      </p>
      {technical && (
        <>
          <p className="text-base">
            Principios activos: {p.activeIngredients.join(", ")}
          </p>
          {p.senasaRegistration && (
            <p className="text-base">Registro SENASA: {p.senasaRegistration}</p>
          )}
        </>
      )}
      {p.usageNotes && <p className="text-base">{p.usageNotes}</p>}
      {p.note && <p className="text-base">{p.note}</p>}
      {warning && (
        <p
          role="alert"
          className="flex gap-2 rounded-md border-2 border-amber-600 bg-amber-50 p-3 text-base font-medium text-amber-950"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          {warning}
        </p>
      )}
      {technical && p.sources.length > 0 && (
        <ul className="flex flex-col gap-1">
          {p.sources.map((s) => (
            <li key={s.url}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-base underline"
              >
                Fuente <ExternalLink className="size-4" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
