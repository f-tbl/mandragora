# AGENTS.md — Mandrágora

App web que diagnostica enfermedades, plagas y carencias de cultivos argentinos (soja, maíz, trigo, vid) a partir de fotos y síntomas, usando Claude. **La especificación completa está en `SPEC.md`: leela antes de implementar cualquier feature, y si una decisión la contradice, actualizá el SPEC en el mismo cambio.**

`CLAUDE.md` es un symlink a este archivo: editá solo `AGENTS.md`.

## Stack
- Next.js (App Router, TypeScript strict) · Tailwind + shadcn/ui (web mobile-first, sin PWA ni modo offline)
- MongoDB con **driver nativo** (sin Mongoose ni Prisma) + Zod · fotos en GridFS
- Claude API con `@anthropic-ai/sdk`, modelo `claude-opus-5-5`
- Runtime y package manager: **bun** · lint y formato: **Biome** · tests: **Vitest**
- Deploy: Railway/Render (Node persistente) + MongoDB Atlas

## Comandos
```bash
bun install
bun run db           # MongoDB local en Docker (docker-compose.yml); db:down para bajarlo
bun run dev          # servidor de desarrollo
bun run check        # tsc --noEmit + biome check + valida data/ (seed --check)
bun run format       # biome format --write
bun run test         # vitest run
bun run seed         # carga data/ en Mongo: inserta o actualiza el catálogo (incluido reviewed), no pisa productos existentes
bun run eval         # eval de diagnóstico: CONSUME CRÉDITOS DE LA API, pedir permiso
```

## Estructura
```
src/
  app/              # rutas; la única API es api/photos
    login/          # page.tsx + actions.ts + _components/ (todo junto a la ruta que lo usa)
    (app)/          # vistas del usuario: diagnóstico, historial, campos y lotes
    api/photos/     # única route handler: fotos de GridFS
  controllers/      # lógica de negocio por recurso (auth, diagnoses, products, catalog); la llaman actions y Server Components
  models/           # schemas Zod + colecciones tipadas de Mongo: única fuente de verdad (Mongo, actions y structured output)
  components/       # UI de toda la app; components/ui = shadcn (no editar a mano salvo necesidad)
  lib/              # infraestructura sin lógica de negocio
    ai/             # cliente Claude, prompts, diagnóstico, verificación de productos
    db/             # conexión Mongo y GridFS
    geo/            # casos cercanos
    auth/           # sesión y requireSession
  config/           # constantes (verification-domains.ts, cultivos, opciones del formulario)
data/               # semilla (JSON) validada por el agrónomo: catalog/<cultivo>/<slug>.json y products/<slug>.json
scripts/            # seed.ts (bun run seed)
eval/               # fotos etiquetadas + script del eval
```

## Convenciones
- **Idioma:** código, identificadores y comentarios en inglés. Textos de UI y prompts de Claude en español neutro. Los valores de dominio en los datos quedan en español (`"soja"`, `"enfermedad"`, `"roya asiática"`).
- Los tipos se derivan de Zod (`z.infer`); no se duplican interfaces a mano.
- Toda entrada externa se valida con Zod en el borde: request, formData, respuesta de Claude, documentos leídos de Mongo cuando vienen de datos cargados por usuarios.
- Server Components por defecto; `"use client"` solo donde hace falta.
- **Componentes:** Los componentes de una ruta van en una carpeta `_components/` (privada: no genera rutas) dentro del segmento más alto que los usa: si los usan `diagnosticos/`, `diagnosticos/nuevo/` y `diagnosticos/[id]/`, van en `diagnosticos/_components/`; si solo los usa `nuevo/`, en `diagnosticos/nuevo/_components/`. Cuando un componente pasa a usarse en otra rama, se sube al padre común. `src/components/` queda para lo que usa toda la app (shadcn en `components/ui`).
- **Sin API REST:** se lee desde Server Components y se escribe con Server Actions. Cada action va en un `actions.ts` dentro de la ruta que la usa (`app/login/actions.ts`); si la usan varias rutas, en el segmento padre común. La action solo hace auth → Zod → controller → devolver. Ver SPEC §9.
- Secrets solo por `process.env`, leídos y validados en `src/lib/env.ts`. Nunca se exponen al cliente.
- Comentarios solo para explicar el *por qué*.

## Reglas de dominio (no negociables)
1. **La IA nunca inventa productos ni dosis.** Solo cita productos de la colección `products` (cargados por el equipo en `data/products/`). Cualquier prompt o schema que permita lo contrario es un bug.
2. **Solo se diagnostica lo que está en el catálogo** (`catalog_entries` con `reviewed: true`). Si nada coincide, Claude devuelve `rejected` con motivo "No identificado".
3. **Nada que llegue al cliente lleva coordenadas** (retornos de Server Actions ni props de Client Components). Los casos cercanos solo salen como resumen agregado. Hay un test que lo verifica; no lo borres. **Única excepción:** el contorno de los campos y lotes del propio rol, para dibujarlos en el mapa de `/campos` (SPEC §6.1). Nunca los `location` de los diagnósticos ni datos de otro rol.
4. Los productos con verificación `mismatch` o `not_found` se muestran **con aviso**. Si la verificación está vencida o en `pending`, se verifica antes de usarse.
5. Todo resultado lleva el disclaimer de consultar a un ingeniero agrónomo.
6. Las rondas sugeridas son 2; Claude solo puede seguir preguntando si es imprescindible, con un tope duro de 4 (`MAX_ROUNDS`). En la última, el schema no admite `needs_info`: Claude tiene que devolver `final` o `rejected`.

## Claude API
- Se llama siempre a través de `src/lib/ai/client.ts`, nunca con `new Anthropic()` suelto.
- Structured outputs con `client.messages.parse` + `zodOutputFormat`, con los schemas de `src/models`.
- `output_config.effort: "high"` para el diagnóstico. Thinking adaptativo: no se puede desactivar en Opus 5.5, así que no mandes `thinking: {type: "disabled"}` ni `budget_tokens`.
- Fallbacks del servidor habilitados (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). Revisá siempre `stop_reason` (`refusal`, `max_tokens`) antes de leer el contenido.
- `tool_choice` forzado (`any`/`tool`) devuelve 400 en este modelo; usá `auto`.
- El diagnóstico es un pipeline (SPEC §3.3): extracción → preselección del catálogo en código → diagnóstico (con red de seguridad sobre el catálogo completo) → manejo con los productos asignados a la entrada ganadora.
- Prompt caching: el system prompt de cada etapa va primero y no cambia entre requests. Nada volátil (fechas, IDs, catálogo preseleccionado) antes del breakpoint.
- Guardá `usage` de cada llamada en el diagnóstico (sirve para medir el costo por diagnóstico).
- Verificación de productos: `web_search_20260209` + `web_fetch_20260209` con `allowed_domains` de `src/config/verification-domains.ts`.

## Testing
- Lógica pura en `src/controllers` y `src/lib` con tests Vitest al lado (`*.test.ts`).
- Cubrir siempre: vencimiento de verificación, casos cercanos (incluido que no salgan coordenadas), límite diario, armado del prompt, preselección del catálogo y corte de rondas.
- Los tests no llaman a la API real de Claude: se mockea `src/lib/ai/client.ts`.

## Git y autonomía
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`). Una rama por feature: `feat/<nombre>`, `fix/<nombre>`.
- **Sin pedir permiso podés:** commitear en tu rama, pushear y abrir un PR a `main`, e instalar dependencias (justificalas en el PR).
- **Pedí permiso antes de:** correr `bun run eval`, mergear a `main`, borrar datos de Mongo y tocar `.env`.
- `data/` es la fuente de verdad del catálogo (no hay panel de administración): el agrónomo aprueba una entrada poniendo `reviewed: true` y `reviewedBy` en el JSON, en un PR, y el seed lo sube a Mongo.

## Skills
En `.agents/skills/` (`.claude/skills` es un symlink): `catalog-entry`, `add-product`, `server-action`, `prompt-change`, `run-eval`, `eval-case`, `ui-screen`, `demo-prep`. Usá la que corresponda antes de empezar la tarea.
- Nunca commitees `.env` ni credenciales.

## Definición de terminado
Una tarea está terminada cuando `bun run check` y `bun run test` pasan, el SPEC está actualizado si cambió algo de comportamiento y el PR describe qué se probó.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
