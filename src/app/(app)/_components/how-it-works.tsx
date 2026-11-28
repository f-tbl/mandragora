"use client";

import { Camera, ClipboardCheck, MessageCircleQuestion, X } from "lucide-react";
import { useEffect, useState } from "react";

const SEEN_KEY = "mandragora:intro-seen";
const SEEN_EVENT = "mandragora:intro-seen";

const STEPS = [
  {
    icon: Camera,
    title: "Saca una foto",
    text: "De la hoja, el tallo o la espiga afectada, y cuenta lo que ves.",
  },
  {
    icon: MessageCircleQuestion,
    title: "Responde unas preguntas",
    text: "Si falta un dato clave, como el estado del cultivo, te lo preguntamos.",
  },
  {
    icon: ClipboardCheck,
    title: "Recibe el diagnóstico",
    text: "El problema más probable, cómo distinguirlo y qué productos registrados usar.",
  },
] as const;

export function markIntroSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {}
  window.dispatchEvent(new Event(SEEN_EVENT));
}

/**
 * Shown only until the user closes it or sends their first diagnosis.
 * Starts hidden so the server HTML matches before localStorage is read.
 */
export function HowItWorks() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      setOpen(!localStorage.getItem(SEEN_KEY));
    } catch {}
    const hide = () => setOpen(false);
    window.addEventListener(SEEN_EVENT, hide);
    return () => window.removeEventListener(SEEN_EVENT, hide);
  }, []);

  if (!open) return null;

  function close() {
    markIntroSeen();
    setOpen(false);
  }

  return (
    <section
      aria-labelledby="como-funciona"
      className="rise relative rounded-2xl bg-ink p-5 text-ink-foreground sm:p-6"
    >
      <span
        aria-hidden
        className="mandrake pointer-events-none absolute -top-4 right-2 h-40 w-24 text-ink-foreground opacity-[0.08] sm:right-6"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="como-funciona"
            className="font-mono text-xs font-medium tracking-[0.14em] text-pollen uppercase"
          >
            Cómo funciona
          </h2>
          <p className="text-lg font-semibold">
            Tu primer diagnóstico en tres pasos
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar la explicación"
          className="-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted outline-none hover:text-ink-foreground focus-visible:ring-3 focus-visible:ring-pollen/60"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <ol className="relative mt-4 grid gap-4 sm:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-3 sm:flex-col sm:gap-2">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink-foreground text-ink">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="font-semibold">
                <span className="mr-1.5 font-mono text-xs text-ink-muted">
                  0{i + 1}
                </span>
                {title}
              </p>
              <p className="text-sm text-ink-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="relative mt-4 text-sm text-ink-muted">
        Si eliges el campo, lo diagnosticado antes ahí y en los campos vecinos
        se suma como factor de riesgo.
      </p>

      <div className="relative mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-muted">
          Orienta, no reemplaza a un ingeniero agrónomo.
        </p>
        <button
          type="button"
          onClick={close}
          className="h-11 rounded-lg bg-pollen px-5 text-base font-semibold text-ink outline-none hover:bg-pollen/90 focus-visible:ring-3 focus-visible:ring-ink-foreground/70"
        >
          Entendido, empezar
        </button>
      </div>
    </section>
  );
}
