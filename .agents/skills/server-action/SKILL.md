---
name: server-action
description: Crear o modificar una Server Action (actions.ts junto a la ruta que la usa) siguiendo las convenciones del proyecto (sesión y rol, Zod en el borde, sin coordenadas en el retorno, streaming con async generator si corresponde, test). Usar para cualquier escritura de datos o cambio en lo que una action recibe o devuelve.
---

# Server Action

## Checklist
1. **Contrato:** revisá las tablas de `SPEC.md` §10. Si la action es nueva o cambia lo que recibe o devuelve, actualizá esa tabla en el mismo PR.
2. **Ubicación:** `actions.ts` con `"use server"` arriba, dentro de la ruta que la usa (`src/app/login/actions.ts`). Si la usan varias rutas, en el segmento padre común (`logout` en `src/app/(app)/actions.ts`).
3. **Lecturas no son actions:** si solo hay que mostrar datos, leé Mongo desde un Server Component.
4. **Auth:** toda action empieza con `await requireSession()` o `await requireSession("admin")` de `src/lib/auth`. El proxy no protege actions.
5. **Entrada:** los argumentos llegan del cliente y no son confiables. Parsealos con un schema de `src/models` usando `safeParse`. Si falla, devolvé `{ ok: false, error, issues }` (no tires excepciones para errores esperables). Con fotos en `FormData`:
   - Validá la cantidad (≤ 5), el tipo MIME de imagen y el tamaño.
6. **Lógica en `src/controllers`, no en la action.** La action solo hace: auth → parsear → llamar al controller → devolver.
7. **Salida:**
   - Solo objetos serializables: `_id` → `id` (string), fechas como `Date` o ISO.
   - **Nunca devuelvas `location` ni coordenadas.** Usá `toPublicDiagnosis()`; no devuelvas documentos de Mongo directo.
   - Si cambió algo que se ve en otra pantalla, `revalidatePath` / `updateTag`.
   - `redirect()` va fuera de cualquier `try/catch`.
8. **Streaming** (diagnóstico, respuestas a rondas): la action es un `async function*` que emite `{ type: "step", step }` y al final `{ type: "result", … }` o `{ type: "error", … }`. El cliente lo consume con `for await (const ev of await createDiagnosis(fd))`.
9. **Errores:** devolvé `{ ok: false, error }` con un mensaje en español neutro para límite diario, no encontrado o rol incorrecto. Si falla Claude o Mongo, mensaje genérico al usuario y el detalle solo en el log.
10. **Test:** `*.test.ts` para la función del controller que agregaste. Si toca diagnósticos, verificá que el retorno no contenga `coordinates`.
11. `bun run check && bun run test`.

## Reglas
- Los mensajes al usuario van en español neutro; los logs, en inglés.
- Nada de `new Anthropic()` en una action: todo pasa por `src/lib/ai/client.ts`.
