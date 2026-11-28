---
name: api-route
description: Crear o modificar un route handler de Next.js en src/app/api/ siguiendo las convenciones del proyecto (sesión y rol, Zod en el borde, sin coordenadas en la respuesta, streaming NDJSON si corresponde, test). Usar para cualquier endpoint nuevo o cambio de contrato de la API.
---

# Route handler

## Checklist
1. **Contrato:** revisá la tabla de API en `SPEC.md` §10. Si el endpoint es nuevo o cambia su contrato, actualizá esa tabla en el mismo PR.
2. **Ubicación:** `src/app/api/<recurso>/route.ts` (o `[id]/route.ts`). Las rutas de administración van en `src/app/api/admin/...`.
3. **Auth:** el handler empieza con `requireSession()` o `requireSession("admin")` de `src/lib/auth`. No confíes solo en el middleware.
4. **Entrada:** se parsea con un schema de `src/lib/schemas` usando `safeParse`. Si falla, responde 400 con `{ error, issues }`. Para multipart:
   - Validá la cantidad de fotos (≤ 5), el tipo MIME de imagen y el tamaño.
5. **Lógica en `src/lib`, no en el handler.** El handler solo hace: auth → parsear → llamar a lib → serializar.
6. **Salida:**
   - Se serializa con un schema de respuesta.
   - **Nunca devuelvas `location` ni coordenadas.** Usá `toPublicDiagnosis()`; no devuelvas documentos de Mongo directo.
   - `_id` se convierte a `id` (string).
7. **Streaming** (diagnóstico, respuestas a rondas):
   - `ReadableStream` con líneas NDJSON: `{"type":"step","step":"…"}` y al final `{"type":"result",…}` o `{"type":"error",…}`.
   - Header `Content-Type: application/x-ndjson`.
8. **Errores:**
   - Límite diario: 429.
   - No encontrado: 404.
   - Rol incorrecto: 403.
   - Error de Claude o Mongo: 502/500 con un mensaje genérico en español y el detalle solo en el log.
9. **Test:** `*.test.ts` para la función de `src/lib` que agregaste. Si toca diagnósticos, verificá que la respuesta no contenga `coordinates`.
10. `bun run check && bun run test`.

## Reglas
- Los mensajes al usuario van en español neutro; los logs, en inglés.
- Nada de `new Anthropic()` en un handler: todo pasa por `src/lib/ai/client.ts`.
