"use client";

import {
  ArrowUp,
  Camera,
  Check,
  Loader2,
  MapPin,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { CROP_LABELS, CROPS, type Crop } from "@/config/crops";
import {
  FIELD_LABELS,
  FORM_FIELDS,
  type FormField,
  fieldOptions,
  labelFor,
  type Option,
  SINGLE_CHOICE,
  values,
} from "@/config/form-options";
import { compressPhoto } from "@/lib/image/compress";
import {
  type DiagnosisEvent,
  MAX_PHOTOS,
  type PendingRound,
  type PublicDiagnosis,
} from "@/models/diagnosis";
import { ResultView } from "../[id]/result-view";
import { answerRound, createDiagnosis } from "./actions";

// Inputs rendered inside chat bubbles join the composer form through this id.
const FORM_ID = "diagnosis-chat";
const PHOTO_INPUT_ID = "diagnosis-chat-photo";
const CROP_KEY = "mandragora:crop";

type Photo = { file: File; url: string };
type Geo =
  | { state: "off" }
  | { state: "asking" }
  | { state: "on"; lat: number; lng: number }
  | { state: "denied" };
type Phase =
  | { kind: "start" }
  | { kind: "answering"; id: string }
  | { kind: "done"; id: string };
type UserMsg = { text?: string; photos: string[]; chips: string[] };
type MsgBody =
  | ({ from: "user" } & UserMsg)
  | { from: "bot"; kind: "steps"; steps: string[]; done: boolean }
  | { from: "bot"; kind: "round"; round: PendingRound; active: boolean }
  | { from: "bot"; kind: "result"; diagnosis: PublicDiagnosis };
type Msg = { id: number } & MsgBody;
// Guided-form values chosen in the details panel or a question round, keyed by field.
type Fields = Partial<Record<FormField, string[]>>;

const chip =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-border bg-card px-4 text-base has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-default has-disabled:opacity-60";

function Chips({
  name,
  options,
  type = "checkbox",
  disabled,
}: {
  name: string;
  options: Option[];
  type?: "checkbox" | "radio";
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.value} className={chip}>
          <input
            type={type}
            name={name}
            value={o.value}
            form={FORM_ID}
            disabled={disabled}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** shadcn Combobox: multi-select with chips, or single select for one-value fields. */
function FieldSelect({
  crop,
  field,
  value,
  onChange,
  disabled,
}: {
  crop: Crop;
  field: FormField;
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const anchor = useComboboxAnchor();
  const options = fieldOptions(crop, field);
  const label = (v: string) => labelFor(options, v);
  const list = (
    <ComboboxContent
      anchor={SINGLE_CHOICE.includes(field) ? undefined : anchor}
    >
      <ComboboxEmpty>Sin coincidencias.</ComboboxEmpty>
      <ComboboxList>
        {(v: string) => (
          <ComboboxItem key={v} value={v} className="min-h-11 text-base">
            {label(v)}
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  );

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-base font-semibold">
        {FIELD_LABELS[field]}
      </Label>
      {SINGLE_CHOICE.includes(field) ? (
        <Combobox
          items={values(options)}
          value={value[0] ?? null}
          onValueChange={(v) => onChange(v ? [v] : [])}
          itemToStringLabel={label}
          disabled={disabled}
        >
          <ComboboxInput
            id={id}
            placeholder="Elegir…"
            showClear
            disabled={disabled}
            className="h-12 text-base"
          />
          {list}
        </Combobox>
      ) : (
        <Combobox
          multiple
          items={values(options)}
          value={value}
          onValueChange={onChange}
          itemToStringLabel={label}
          disabled={disabled}
        >
          <ComboboxChips ref={anchor} className="min-h-12 text-base">
            <ComboboxValue>
              {(selected: string[]) => (
                <>
                  {selected.map((v) => (
                    <ComboboxChip key={v} className="h-8 text-sm">
                      {label(v)}
                    </ComboboxChip>
                  ))}
                  <ComboboxChipsInput
                    id={id}
                    placeholder={selected.length ? "" : "Elegir uno o más…"}
                    className="h-9"
                  />
                </>
              )}
            </ComboboxValue>
          </ComboboxChips>
          {list}
        </Combobox>
      )}
    </div>
  );
}

function BotBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex max-w-[90%] flex-col gap-3 self-start rounded-2xl rounded-bl-sm border-2 border-border bg-card p-4 text-base">
      {children}
    </div>
  );
}

function RoundBubble({
  round,
  crop,
  active,
  disabled,
  fields,
  setField,
}: {
  round: PendingRound;
  crop: Crop;
  fields: Fields;
  setField: (f: FormField, v: string[]) => void;
  active: boolean;
  disabled: boolean;
}) {
  if (!active) {
    return (
      <BotBubble>
        <p>Te pedí algunos datos más:</p>
        <ul className="list-disc pl-5">
          {round.askFields.map((f) => (
            <li key={f}>{FIELD_LABELS[f]}</li>
          ))}
          {round.questions.map((q) => (
            <li key={q.question}>{q.question}</li>
          ))}
          {round.photoRequests.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </BotBubble>
    );
  }
  return (
    <BotBubble>
      <p className="font-medium">
        Para afinar el diagnóstico necesito algunos datos más. Responde lo que
        sepas.
      </p>
      {round.askFields.map((f) => (
        <FieldSelect
          key={f}
          crop={crop}
          field={f}
          value={fields[f] ?? []}
          onChange={(v) => setField(f, v)}
          disabled={disabled}
        />
      ))}
      {round.questions.map((q, i) => (
        <fieldset key={q.question} className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-semibold">{q.question}</legend>
          <Chips
            name={`q${i}`}
            type="radio"
            disabled={disabled}
            options={[
              ...q.options.map((o) => ({ value: o, label: o })),
              { value: "", label: "No sé" },
            ]}
          />
        </fieldset>
      ))}
      {round.photoRequests.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Fotos que ayudarían</p>
          <ul className="flex flex-col gap-2">
            {round.photoRequests.map((r) => (
              <li key={r} className="flex items-start gap-2">
                <Camera className="mt-0.5 size-5 shrink-0" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
          <label
            htmlFor={PHOTO_INPUT_ID}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary px-4 font-medium"
          >
            <Camera className="size-5" aria-hidden /> Agregar foto
          </label>
        </div>
      )}
      <p>Cuando termines, toca Enviar. También puedes saltear este paso.</p>
    </BotBubble>
  );
}

function requestLocation(setGeo: (g: Geo) => void) {
  if (!("geolocation" in navigator)) return setGeo({ state: "denied" });
  setGeo({ state: "asking" });
  navigator.geolocation.getCurrentPosition(
    (pos) =>
      setGeo({
        state: "on",
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      }),
    () => setGeo({ state: "denied" }),
    { enableHighAccuracy: false, timeout: 15000 },
  );
}

export function DiagnosisChat({ disclaimer }: { disclaimer: string }) {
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
  const [details, setDetails] = useState(false);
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

  const askLocation = () => requestLocation(setGeo);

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
    firstSend.current = { fd, msg };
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
      <fieldset disabled={locked} className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Cultivo</legend>
        <div className="grid grid-cols-4 gap-2">
          {CROPS.map((c) => (
            <label key={c} className={`${chip} justify-center px-2`}>
              <input
                type="radio"
                name="crop-choice"
                value={c}
                className="sr-only"
                checked={crop === c}
                onChange={() => chooseCrop(c)}
              />
              {CROP_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>

      <div aria-live="polite" className="flex flex-1 flex-col gap-3">
        <BotBubble>
          <p>
            Toma una foto de la parte afectada y cuéntame qué ves. Si me falta
            algún dato, te lo voy a preguntar.
          </p>
        </BotBubble>

        {messages.map((m) => {
          if (m.from === "user")
            return (
              <div
                key={m.id}
                className="flex max-w-[85%] flex-col gap-2 self-end rounded-2xl rounded-br-sm bg-primary p-3 text-base text-primary-foreground"
              >
                {m.photos.length > 0 && (
                  <ul className="grid grid-cols-3 gap-1">
                    {m.photos.map((url, i) => (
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
                {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                {m.chips.length > 0 && <p>{m.chips.join(" · ")}</p>}
              </div>
            );
          if (m.kind === "steps")
            return m.done ? null : (
              <BotBubble key={m.id}>
                <ol className="flex flex-col gap-2">
                  {m.steps.map((s, i) => (
                    <li key={s} className="flex items-center gap-2">
                      {i < m.steps.length - 1 ? (
                        <Check className="size-5 text-primary" aria-hidden />
                      ) : (
                        <Loader2 className="size-5 animate-spin" aria-hidden />
                      )}
                      {s}
                    </li>
                  ))}
                  {m.steps.length === 0 && (
                    <li className="flex items-center gap-2">
                      <Loader2 className="size-5 animate-spin" aria-hidden />
                      Enviando…
                    </li>
                  )}
                </ol>
                <p>Puede tardar hasta un minuto.</p>
              </BotBubble>
            );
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
            <div className="flex flex-col gap-2">
              <span className="text-base font-semibold">Ubicación</span>
              <div className="flex min-h-11 items-center gap-2 text-base">
                {geo.state === "asking" ? (
                  <Loader2
                    className="size-5 shrink-0 animate-spin"
                    aria-hidden
                  />
                ) : (
                  <MapPin className="size-5 shrink-0" aria-hidden />
                )}
                <span className="flex-1">
                  {
                    {
                      asking: "Obteniendo ubicación…",
                      on: "Ubicación agregada. Solo se usa para contar casos cercanos.",
                      off: "Sin ubicación.",
                      denied:
                        "No pudimos obtener la ubicación. Puedes seguir sin ella.",
                    }[geo.state]
                  }
                </span>
                {geo.state !== "asking" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 shrink-0 text-base"
                    disabled={busy}
                    onClick={() =>
                      geo.state === "on"
                        ? setGeo({ state: "off" })
                        : askLocation()
                    }
                  >
                    {geo.state === "on"
                      ? "Quitar"
                      : geo.state === "denied"
                        ? "Reintentar"
                        : "Agregar"}
                  </Button>
                )}
              </div>
            </div>
          </section>
        )}
        <div ref={endRef} />
      </div>

      {phase.kind === "done" ? (
        <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
          {error && (
            <p
              role="alert"
              className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base font-medium text-destructive"
            >
              {error}
            </p>
          )}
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
          className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur"
        >
          {error && (
            <p
              role="alert"
              className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base font-medium text-destructive"
            >
              {error}
            </p>
          )}
          {photos.length > 0 && (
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
                    onClick={() => removePhoto(p)}
                    disabled={busy}
                    className="absolute -top-1 -right-1 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    aria-label={`Quitar foto ${i + 1}`}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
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
