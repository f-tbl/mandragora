"use client";

import { useState } from "react";
import { CROP_LABELS } from "@/config/crops";
import type { PublicDiagnosis } from "@/models/diagnosis";
import type { FieldContext } from "@/models/field";
import { DiagnosisPhotos } from "./diagnosis-photos";
import { Disclaimer } from "./disclaimer";
import { ProductCard } from "./product-card";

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
        <DiagnosisPhotos ids={diagnosis.photoIds} />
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
      <DiagnosisPhotos ids={diagnosis.photoIds} />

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

      {diagnosis.result.fieldContext && (
        <FieldContextCard ctx={diagnosis.result.fieldContext} />
      )}

      <Disclaimer text={disclaimer} />
    </section>
  );
}

/** What the diagnosis took into account about the field (SPEC §6.1). */
function FieldContextCard({ ctx }: { ctx: FieldContext }) {
  const flagged = [
    ...ctx.history.map((h) => `${h.name}: diagnosticado antes en este campo`),
    ...ctx.neighbors.map(
      (n) =>
        `${n.name}: ${n.cases} ${n.cases === 1 ? "caso" : "casos"} en ${n.fields} ${n.fields === 1 ? "campo vecino" : "campos vecinos"}`,
    ),
  ];
  return (
    <section className="flex flex-col gap-2 rounded-lg border-2 border-amber-500/60 bg-amber-500/10 p-4">
      <h2 className="text-lg font-semibold">Campo: {ctx.fieldName}</h2>
      {flagged.length ? (
        <>
          <p className="text-base">Se tuvo en cuenta como factor de riesgo:</p>
          <ul className="list-disc pl-5 text-base">
            {flagged.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-base">
          Sin problemas previos en el campo ni en campos vecinos (a menos de{" "}
          {ctx.neighborKm} km).
        </p>
      )}
    </section>
  );
}
