"use client";

import { AlertTriangle, ExternalLink } from "lucide-react";
import { useState } from "react";
import { CROP_LABELS } from "@/config/crops";
import type { PublicDiagnosis, ResultProduct } from "@/models/diagnosis";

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

function Photos({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <ul className="grid grid-cols-3 gap-2">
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

function Disclaimer({ text }: { text: string }) {
  return (
    <p
      role="note"
      className="rounded-lg border-2 border-primary bg-card p-4 text-base font-medium"
    >
      {text}
    </p>
  );
}

function ProductCard({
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

export function ResultView({
  diagnosis,
  disclaimer,
}: {
  diagnosis: PublicDiagnosis;
  disclaimer: string;
}) {
  const [technical, setTechnical] = useState(false);
  const header = (
    <p className="text-base">
      {CROP_LABELS[diagnosis.crop]} ·{" "}
      {new Date(diagnosis.createdAt).toLocaleString("es-AR")}
    </p>
  );

  if (diagnosis.status === "rejected" && diagnosis.rejection) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <Photos ids={diagnosis.photoIds} />
        <div
          role="alert"
          className="rounded-lg border-2 border-destructive bg-destructive/10 p-4"
        >
          <p className="text-lg font-semibold">
            {diagnosis.rejection.reason === "no_identificado"
              ? "No identificado"
              : "No pudimos diagnosticar"}
          </p>
          <p className="text-base">{diagnosis.rejection.message}</p>
        </div>
        <Disclaimer text={disclaimer} />
      </section>
    );
  }

  if (diagnosis.status !== "final" || !diagnosis.result) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <p
          role="alert"
          className="rounded-lg border-2 border-border bg-card p-4 text-base"
        >
          Este diagnóstico no se completó. Puedes intentarlo de nuevo.
        </p>
      </section>
    );
  }

  const [top, ...others] = diagnosis.result.candidates;
  const { practices, products } = diagnosis.result.management;

  return (
    <section className="flex flex-col gap-6">
      {header}
      <Photos ids={diagnosis.photoIds} />

      <fieldset className="grid grid-cols-2 rounded-lg border-2 border-primary p-1">
        <legend className="sr-only">Nivel de detalle</legend>
        {[
          { value: false, label: "Simple" },
          { value: true, label: "Técnico" },
        ].map((o) => (
          <label
            key={o.label}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-md text-base font-medium has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="detail"
              className="sr-only"
              checked={technical === o.value}
              onChange={() => setTechnical(o.value)}
            />
            {o.label}
          </label>
        ))}
      </fieldset>

      <article className="flex flex-col gap-3 rounded-lg border-2 border-primary bg-card p-4">
        <p className="text-base font-medium">
          Diagnóstico más probable · {top.confidence}%
        </p>
        <h2 className="text-2xl font-semibold">{top.name}</h2>
        {technical && (top.scientificName || top.causalAgent) && (
          <p className="text-base italic">
            {[top.scientificName, top.causalAgent].filter(Boolean).join(" · ")}
          </p>
        )}
        <p className="text-base">{technical ? top.technical : top.simple}</p>
        {technical && top.matchReasons.length > 0 && (
          <>
            <h3 className="text-base font-semibold">Qué coincide</h3>
            <ul className="list-disc pl-5 text-base">
              {top.matchReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </>
        )}
      </article>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Qué hacer</h2>
        {practices.length > 0 && (
          <ul className="list-disc pl-5 text-base">
            {practices.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {products.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {products.map((p) => (
              <ProductCard key={p.productId} p={p} technical={technical} />
            ))}
          </ul>
        ) : (
          <p className="text-base">
            No hay productos cargados para este problema. Consulta a un
            ingeniero agrónomo.
          </p>
        )}
      </section>

      {others.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Otras posibilidades</h2>
          <ul className="flex flex-col gap-3">
            {others.map((c) => (
              <li
                key={c.catalogId}
                className="flex flex-col gap-2 rounded-lg border-2 border-border bg-card p-4"
              >
                <p className="text-lg font-semibold">
                  {c.name} · {c.confidence}%
                </p>
                <p className="text-base">
                  {technical ? c.technical : c.simple}
                </p>
                <p className="text-base">
                  <span className="font-semibold">Cómo distinguirlo: </span>
                  {c.differentiators}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Disclaimer text={disclaimer} />
    </section>
  );
}
