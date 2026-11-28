"use client";

import { ArrowUp, Camera, Loader2, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import {
  FORM_FIELDS,
  type FormField,
  fieldOptions,
  labelFor,
} from "@/config/form-options";
import { compressPhoto } from "@/lib/image/compress";
import {
  type DiagnosisEvent,
  MAX_PHOTOS,
  type PendingRound,
  type PublicDiagnosis,
} from "@/models/diagnosis";
import { answerRound, createDiagnosis } from "../../actions";
import { markIntroSeen } from "../how-it-works";
import { ResultView } from "../result/result-view";
import { BotBubble } from "./bot-bubble";
import {
  type Fields,
  FORM_ID,
  PHOTO_INPUT_ID,
  type Photo,
  type UserMsg,
} from "./chat-ui";
import { CropPicker } from "./crop-picker";
import { ErrorAlert } from "./error-alert";
import { FieldChoice, type FieldOption } from "./field-choice";
import { FieldSelect } from "./field-select";
import { type Geo, LocationField, requestLocation } from "./location-field";
import { PhotoTray } from "./photo-tray";
import { RoundBubble } from "./round-bubble";
import { StepsBubble } from "./steps-bubble";
import { UserBubble } from "./user-bubble";

const CROP_KEY = "mandragora:crop";

type Phase =
  | { kind: "start" }
  | { kind: "answering"; id: string }
  | { kind: "done"; id: string };
type MsgBody =
  | ({ from: "user" } & UserMsg)
  | { from: "bot"; kind: "steps"; steps: string[]; done: boolean }
  | { from: "bot"; kind: "round"; round: PendingRound; active: boolean }
  | { from: "bot"; kind: "result"; diagnosis: PublicDiagnosis };
type Msg = { id: number } & MsgBody;

export function DiagnosisChat({
  disclaimer,
  fields: ownFields,
  initialField,
}: {
  disclaimer: string;
  /** The role's fields (SPEC §6.1): only ids and names. */
  fields: FieldOption[];
  initialField?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const blobUrls = useRef(new Set<string>());
  // What was sent first, so a crop mismatch can be resent with another crop.
  const firstSend = useRef<{ fd: FormData; msg: UserMsg } | null>(null);

  const [crop, setCrop] = useState<Crop | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "start" });
  const [messages, setMessages] = useState<Msg[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [geo, setGeo] = useState<Geo>({ state: "off" });
  const [fieldChoice, setFieldChoice] = useState(initialField ?? "auto");
  // Coming from a field's profile: show the details so the chosen field is visible.
  const [details, setDetails] = useState(Boolean(initialField));
  const [fields, setFields] = useState<Fields>({});
  const setField = (f: FormField, v: string[]) =>
    setFields((prev) => ({ ...prev, [f]: v }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [compressing, setCompressing] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CROP_KEY);
      if (CROPS.includes(saved as Crop)) setCrop(saved as Crop);
    } catch {}
    // On by default (SPEC §3.1); the user can remove it before sending.
    requestLocation(setGeo);
    const urls = blobUrls.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the thread grows
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  function chooseCrop(c: Crop) {
    setCrop(c);
    // Phenology options depend on the crop.
    setFields(({ phenology: _, ...rest }) => rest);
    try {
      localStorage.setItem(CROP_KEY, c);
    } catch {}
  }

  function push(m: MsgBody) {
    const id = nextId.current++;
    setMessages((prev) => [...prev, { ...m, id }]);
    return id;
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setCompressing(true);
    setError(null);
    try {
      const room = MAX_PHOTOS - photos.length;
      const compressed = await Promise.all(
        Array.from(files).slice(0, room).map(compressPhoto),
      );
      const added = compressed.map((file) => {
        const url = URL.createObjectURL(file);
        blobUrls.current.add(url);
        return { file, url };
      });
      setPhotos((prev) => [...prev, ...added]);
      if (files.length > room)
        setError(`Puedes subir hasta ${MAX_PHOTOS} fotos por mensaje.`);
    } catch {
      setError("No pudimos procesar una de las fotos. Prueba con otra.");
    } finally {
      setCompressing(false);
    }
  }

  function removePhoto(p: Photo) {
    URL.revokeObjectURL(p.url);
    blobUrls.current.delete(p.url);
    setPhotos((prev) => prev.filter((x) => x !== p));
  }

  async function send(
    fd: FormData,
    msg: UserMsg,
    target: { kind: "create" } | { kind: "answer"; id: string },
  ) {
    const firstId = nextId.current;
    push({ from: "user", ...msg });
    const stepsId = push({
      from: "bot",
      kind: "steps",
      steps: [],
      done: false,
    });
    setBusy(true);
    setError(null);

    let outcome = null as DiagnosisEvent | null;
    try {
      const stream =
        target.kind === "create"
          ? await createDiagnosis(fd)
          : await answerRound(target.id, fd);
      for await (const ev of stream) {
        if (ev.type !== "step") outcome = ev;
        else
          setMessages((prev) =>
            prev.map((m) =>
              m.id === stepsId && m.from === "bot" && m.kind === "steps"
                ? { ...m, steps: [...m.steps, ev.step] }
                : m,
            ),
          );
      }
    } catch {
      outcome = {
        type: "error",
        error: "Se perdió la conexión con el servidor. Inténtalo de nuevo.",
      };
    } finally {
      setBusy(false);
    }

    if (outcome?.type !== "result") {
      // Undo this exchange: what the user wrote is still in the composer to retry.
      setMessages((prev) => prev.filter((m) => m.id < firstId));
      setError(
        outcome?.type === "error"
          ? outcome.error
          : "No recibimos respuesta. Inténtalo de nuevo.",
      );
      return;
    }

    const d = outcome.diagnosis;
    setMessages((prev) =>
      prev.map((m) =>
        m.from === "bot" && m.kind === "steps" && m.id === stepsId
          ? { ...m, done: true }
          : m.from === "bot" && m.kind === "round"
            ? { ...m, active: false }
            : m,
      ),
    );
    formRef.current?.reset();
    setFields({});
    setPhotos([]);
    setDetails(false);
    if (d.pendingRound) {
      push({ from: "bot", kind: "round", round: d.pendingRound, active: true });
      setPhase({ kind: "answering", id: d.id });
    } else {
      push({ from: "bot", kind: "result", diagnosis: d });
      setPhase({ kind: "done", id: d.id });
    }
  }

  function chipsOf(fd: FormData, c: Crop) {
    return [
      ...FORM_FIELDS.flatMap((f) =>
        fd.getAll(f).map((v) => labelFor(fieldOptions(c, f), String(v))),
      ),
      ...[0, 1, 2].map((i) => fd.get(`q${i}`)).filter((v): v is string => !!v),
    ];
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || compressing || phase.kind === "done") return;
    if (!crop) return setError("Selecciona el cultivo.");

    const fd = new FormData(e.currentTarget);
    fd.delete("photos");
    for (const f of FORM_FIELDS)
      for (const v of fields[f] ?? []) fd.append(f, v);
    for (const p of photos) fd.append("photos", p.file);
    const text = String(fd.get("freeText") ?? "").trim() || undefined;
    const msg = {
      text,
      photos: photos.map((p) => p.url),
      chips: chipsOf(fd, crop),
    };

    if (phase.kind === "answering") {
      void send(fd, msg, { kind: "answer", id: phase.id });
      return;
    }
    if (!text && !photos.length && !msg.chips.length)
      return setError("Toma una foto o describe lo que ves en el cultivo.");
    fd.set("crop", crop);
    if (geo.state === "on") {
      fd.set("lat", String(geo.lat));
      fd.set("lng", String(geo.lng));
    }
    fd.set("field", fieldChoice);
    firstSend.current = { fd, msg };
    markIntroSeen();
    void send(fd, msg, { kind: "create" });
  }

  function skipRound() {
    if (phase.kind !== "answering" || busy) return;
    void send(
      new FormData(),
      { text: "Prefiero no responder.", photos: [], chips: [] },
      { kind: "answer", id: phase.id },
    );
  }

  function switchCrop(c: Crop) {
    const first = firstSend.current;
    if (!first || busy) return;
    chooseCrop(c);
    const fd = new FormData();
    for (const [k, v] of first.fd) fd.append(k, v);
    fd.set("crop", c);
    // Phenology options depend on the crop.
    fd.delete("phenology");
    void send(
      fd,
      { ...first.msg, text: `Es ${CROP_LABELS[c].toLowerCase()}.`, chips: [] },
      { kind: "create" },
    );
  }

  function restart() {
    setMessages([]);
    setPhase({ kind: "start" });
    setError(null);
    firstSend.current = null;
  }

  const locked = busy || phase.kind !== "start";

  return (
    <div className="flex flex-1 flex-col gap-4">
      <CropPicker crop={crop} onChange={chooseCrop} disabled={locked} />

      <div aria-live="polite" className="flex flex-1 flex-col gap-3">
        <BotBubble>
          <p>
            Toma una foto de la parte afectada y cuéntame qué ves. Si me falta
            algún dato, te lo voy a preguntar.
          </p>
        </BotBubble>

        {messages.map((m) => {
          if (m.from === "user") return <UserBubble key={m.id} {...m} />;
          if (m.kind === "steps")
            return m.done ? null : <StepsBubble key={m.id} steps={m.steps} />;
          if (m.kind === "round")
            return (
              <RoundBubble
                key={m.id}
                round={m.round}
                crop={crop ?? "soja"}
                active={m.active}
                disabled={busy}
                fields={fields}
                setField={setField}
              />
            );
          const detected = m.diagnosis.rejection?.detectedCrop;
          return (
            <div key={m.id} className="flex flex-col gap-3">
              <ResultView diagnosis={m.diagnosis} disclaimer={disclaimer} />
              {detected && firstSend.current && (
                <Button
                  type="button"
                  className="h-14 text-lg"
                  disabled={busy}
                  onClick={() => switchCrop(detected)}
                >
                  Cambiar a {CROP_LABELS[detected].toLowerCase()} y volver a
                  analizar
                </Button>
              )}
            </div>
          );
        })}

        {/* Hidden, not unmounted: closing the panel keeps what was selected. */}
        {phase.kind === "start" && (
          <section
            hidden={!details}
            aria-label="Detalles opcionales"
            className="flex flex-col gap-5 rounded-2xl border-2 border-border bg-card p-4"
          >
            {FORM_FIELDS.filter((f) => crop || f !== "phenology").map((f) => (
              <FieldSelect
                key={f === "phenology" ? `${f}-${crop}` : f}
                crop={crop ?? "soja"}
                field={f}
                value={fields[f] ?? []}
                onChange={(v) => setField(f, v)}
                disabled={busy}
              />
            ))}
            <LocationField geo={geo} setGeo={setGeo} disabled={busy} />
            <FieldChoice
              fields={ownFields}
              value={fieldChoice}
              onChange={setFieldChoice}
              disabled={busy}
            />
          </section>
        )}
        <div ref={endRef} />
      </div>

      {phase.kind === "done" ? (
        <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-2xl lg:border-2 lg:shadow-[0_12px_32px_-16px_rgb(20_38_26/0.45)]">
          <ErrorAlert error={error} />
          <Button
            type="button"
            className="h-14 text-lg"
            onClick={restart}
            disabled={busy}
          >
            Nuevo diagnóstico
          </Button>
          <Link
            href={`/diagnosticos/${phase.id}`}
            className={buttonVariants({
              variant: "outline",
              className: "h-12 text-base",
            })}
          >
            Ver el diagnóstico guardado
          </Link>
        </div>
      ) : (
        <form
          id={FORM_ID}
          ref={formRef}
          onSubmit={onSubmit}
          className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-2xl lg:border-2 lg:shadow-[0_12px_32px_-16px_rgb(20_38_26/0.45)]"
        >
          <ErrorAlert error={error} />
          <PhotoTray photos={photos} onRemove={removePhoto} disabled={busy} />
          {phase.kind === "start" && photos.length === 0 && (
            <p
              role="note"
              className="rounded-lg border-2 border-amber-600 bg-amber-50 px-3 py-2 text-base text-amber-950"
            >
              Sin fotos el diagnóstico es menos preciso.
            </p>
          )}
          <div className="flex items-end gap-2">
            <label
              className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:opacity-50"
              title="Agregar foto"
            >
              {compressing ? (
                <Loader2 className="size-6 animate-spin" aria-hidden />
              ) : (
                <Camera className="size-6" aria-hidden />
              )}
              <span className="sr-only">Toma o elige una foto</span>
              <input
                id={PHOTO_INPUT_ID}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="sr-only"
                disabled={compressing || busy || photos.length >= MAX_PHOTOS}
                onChange={(e) => {
                  void addPhotos(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <label htmlFor="freeText" className="sr-only">
              Describe lo que ves
            </label>
            <textarea
              id="freeText"
              name="freeText"
              rows={1}
              maxLength={2000}
              disabled={busy}
              placeholder={
                phase.kind === "answering"
                  ? "Algo más que quieras agregar…"
                  : "Describe lo que ves…"
              }
              className="field-sizing-content max-h-36 min-h-12 flex-1 resize-none rounded-3xl border-2 border-border bg-card px-4 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <Button
              type="submit"
              className="size-12 shrink-0 rounded-full"
              disabled={busy || compressing}
              aria-label="Enviar"
            >
              {busy ? (
                <Loader2 className="size-6 animate-spin" aria-hidden />
              ) : (
                <ArrowUp className="size-6" aria-hidden />
              )}
            </Button>
          </div>
          {phase.kind === "start" ? (
            <Button
              type="button"
              variant="ghost"
              className="h-11 self-start text-base"
              aria-expanded={details}
              disabled={busy}
              onClick={() => setDetails((d) => !d)}
            >
              <SlidersHorizontal className="size-5" aria-hidden />
              {details ? "Ocultar detalles" : "Agregar detalles"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="h-11 self-start text-base"
              disabled={busy}
              onClick={skipRound}
            >
              Saltear y diagnosticar
            </Button>
          )}
        </form>
      )}
    </div>
  );
}
