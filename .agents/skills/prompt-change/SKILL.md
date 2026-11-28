---
name: prompt-change
description: Modificar prompts, schemas de structured output o parámetros de las llamadas a Claude (diagnóstico, rondas de preguntas, verificación de productos) en src/lib/ai/. Usar cuando se toque cualquier cosa que cambie lo que Claude recibe o devuelve.
---

# Cambio de prompt o llamada a Claude

## Antes de tocar
- Leé `src/lib/ai/` completo y las reglas de dominio de `AGENTS.md`. Un cambio de prompt puede romper una regla sin que lo note ningún test.
- Si hay un reporte anterior en `eval/reports/`, anotá el top-1 y el top-3 de la última corrida para comparar después.

## Invariantes que el cambio tiene que preservar
1. **Productos y dosis solo de la lista provista.** El schema de salida referencia productos por `productId`, no por texto libre. El servidor descarta cualquier `productId` que no haya enviado.
2. **Diagnóstico solo del catálogo:** los candidatos se referencian por `catalogId`. Si no hay match, el resultado es "No identificado".
3. **Estados:** `rejected` | `needs_info` | `final`. En la ronda 2, el schema no permite `needs_info`. Se fuerza desde el servidor eligiendo el schema de la ronda, no solo con el prompt.
4. Cada candidato trae su texto `simple` y su texto `technical`.
5. Los casos cercanos se presentan como indicio y no como prueba.
6. Los textos al usuario van en español neutro.

## Mecánica de la API (Opus 5.5)
- `client.messages.parse` + `zodOutputFormat(schema)`. Si `parsed_output` es `null`, se trata como error.
- `output_config.effort: "high"`. No mandes `thinking` disabled ni `budget_tokens` (devuelven 400).
- `tool_choice` forzado no existe en este modelo: usá `auto` y pedí el uso del tool en el prompt.
- Revisá `stop_reason` antes de leer el resultado: `refusal` (ya hay fallbacks del servidor), `max_tokens`.
- **Caching:** el `system` de cada etapa va primero y es fijo; después, catálogo preseleccionado, contexto del campo, clima e input del usuario. Nada volátil (fecha, id, clima) antes del breakpoint. Comprobalo con `usage.cache_read_input_tokens > 0` en la segunda llamada.
- Si un cambio de SDK o API te genera dudas, consultá la documentación oficial antes de suponer.

## Después
1. `bun run check && bun run test` (incluye los tests de armado del prompt).
2. **Pedí permiso para correr el eval** (consume créditos). Si te lo dan, usá la skill `run-eval` y poné la comparación antes/después en el PR.
3. PR `feat(ai): …` o `fix(ai): …` con el diff del prompt explicado.
