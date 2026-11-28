---
name: catalog-entry
description: Redactar o corregir una entrada del catálogo (enfermedad, plaga, carencia, fitotoxicidad, maleza o daño abiótico) de soja, maíz, trigo o vid en data/catalog/, con fuentes citadas, lista para que el agrónomo la apruebe en el JSON. Usar cuando se pida agregar, completar o corregir una entrada del catálogo.
---

# Entrada del catálogo

Las entradas en `data/catalog/<cultivo>/<slug>.json` son **semilla**. El agrónomo las aprueba en el JSON (`reviewed: true` y `reviewedBy`) en un PR; el seed lo sube a Mongo. Vos nunca pongas `reviewed: true`. Una entrada sin aprobar nunca se usa en diagnósticos.

## Pasos
1. **Evitar duplicados.** Buscá si ya existe: `grep -ril "<nombre o agente>" data/catalog`. Si el problema afecta varios cultivos, es **una sola entrada** con `crops: [...]`. Guardala en la carpeta del cultivo principal.
2. **Investigar en fuentes confiables**, en este orden: INTA (`inta.gob.ar`), SENASA (`argentina.gob.ar/senasa`), universidades nacionales (UNR, UBA-FAUBA, UNLP), Bolsa de Cereales / BCR. Cada dato de síntomas o condiciones tiene que estar respaldado por al menos una fuente en `sources`.
3. **Escribir el JSON** con el schema `CatalogEntrySchema` de `src/models/catalog.ts`. Si el schema y este ejemplo no coinciden, manda el schema.
   ```json
   {
     "slug": "roya-asiatica-soja",
     "crops": ["soja"],
     "type": "enfermedad",
     "name": "Roya asiática de la soja",
     "scientificName": "Phakopsora pachyrhizi",
     "causalAgent": "hongo",
     "organs": ["hoja-enves"],
     "colors": ["castaño", "marrón rojizo"],
     "symptomTypes": ["pustulas", "manchas"],
     "description": "Lesiones pequeñas y angulares, primero en hojas inferiores; pústulas en el envés que liberan un polvillo claro.",
     "conditions": "Mojado foliar prolongado y temperaturas de 15 a 28 °C.",
     "temperature": ["templado", "calido"],
     "humidity": ["alta"],
     "phenology": "Más frecuente desde R1.",
     "lookAlikes": ["mancha-marron-soja", "pustula-bacteriana-soja"],
     "management": { "practices": ["Monitorear el tercio inferior desde R1", "Aplicar ante los primeros síntomas en zonas con antecedentes"] },
     "sources": [{ "title": "INTA – Roya asiática de la soja", "url": "https://..." }]
   }
   ```
4. **Campos que se usan para diagnosticar:**
   - `description`, `colors`, `symptomTypes`, `organs` y `lookAlikes` son lo que Claude compara con la foto.
   - En `description` escribí lo **visible**: forma, tamaño, color, ubicación, progresión.
   - `lookAlikes` son slugs y tienen que existir o crearse. Ahí está lo que más ayuda a desempatar.
   - Los valores de `organs`, `colors` y `symptomTypes` salen de `src/config/form-options.ts`. No inventes valores nuevos sin agregarlos ahí.
   - `temperature` (`frio` < 15 °C, `templado` 15–25 °C, `calido` > 25 °C de media) y `humidity` (`alta` o `baja`) salen de `src/config/climate.ts` (SPEC §2). Se completan con lo que dicen `conditions` y las fuentes; si ninguna lo dice, van vacías. "Fresco" en las fuentes suele ser `templado` (el oídio es de "estaciones frescas" con 18 a 24 °C). Los grados citados se dejan en `conditions`.
5. **Productos y dosis no van acá.** Se cargan con la skill `add-product`.
6. **Validar:** `bun run check` (incluye la validación de `data/` contra Zod).
7. **PR:** usá `feat(catalog): <nombre>` y listá las fuentes. Recordale al agrónomo que la aprobación se hace marcando `reviewed: true` en el JSON.

## Reglas
- Español neutro y sin voseo en `description` y `practices`.
- Si no encontrás una fuente para un dato, no lo pongas. Es mejor un campo vacío que uno inventado.
- No edites una entrada que el agrónomo ya aprobó sin avisarle en el PR.
