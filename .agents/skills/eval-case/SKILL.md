---
name: eval-case
description: Agregar un caso etiquetado al set del eval (eval/cases/<id>/ con fotos comprimidas y case.json). Usar cuando el agrónomo aporte fotos con su diagnóstico, o cuando se quiera convertir un diagnóstico corregido en caso de eval.
---

# Caso de eval

## Estructura
```
eval/cases/<cultivo>-<slug-diagnostico>-<nn>/
  case.json
  1.jpg  2.jpg ...      # hasta 5
```

## Pasos
1. **Fotos:**
   - Comprimí cada foto: lado mayor 1568 px, JPEG con calidad 80 (`bun run eval:compress <carpeta>`).
   - Borrá los metadatos EXIF; **pueden traer GPS**.
   - Nunca commitees originales.
2. **`case.json`** (schema `EvalCaseSchema` en `eval/schema.ts`):
   ```json
   {
     "crop": "soja",
     "form": { "organs": ["hoja-enves"], "symptomTypes": ["pustulas"], "phenology": "R3" },
     "freeText": "Empezó en las hojas de abajo después de varios días de lluvia",
     "expected": "roya-asiatica-soja",
     "acceptable": ["mancha-marron-soja"],
     "answers": { "¿Las pústulas están en el envés?": "Sí" },
     "labeledBy": "agronomo",
     "source": "foto propia, lote en Pergamino, 2026-01"
   }
   ```
   - `expected` es un slug del catálogo, `"rejected"` o `"no-identificado"`.
   - `acceptable` es opcional: diagnósticos que el agrónomo considera razonables con esas fotos.
   - `answers` es opcional: respuestas para las rondas de preguntas, matcheadas por similitud.
3. **Casos negativos** también valen: una foto que no es una planta, o una de maíz cargada como soja. Usalos con `expected: "rejected"`.
4. **Desde un diagnóstico corregido:** exportá las fotos de GridFS y armá `case.json` con la corrección del feedback (👎 + diagnóstico correcto). Sin `location`.
5. **Validar:** `bun run check`.
6. **PR:** usá `test(eval): <id>`. Si `labeledBy` no es el agrónomo, marcalo como pendiente de su revisión.

## Reglas
- Solo fotos con permiso de uso. Si la fuente es de terceros, indicala en `source`.
- Apuntá a casos balanceados: ≥ 5 por cultivo y algunos negativos por cultivo.
