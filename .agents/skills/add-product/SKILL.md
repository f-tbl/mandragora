---
name: add-product
description: Cargar o actualizar un producto fitosanitario interno (registro SENASA, principios activos, usos por cultivo y problema, dosis) en data/products/ con fuentes verificadas. Usar cuando se pida agregar un producto, una dosis o un uso registrado.
---

# Producto fitosanitario interno

Una dosis equivocada es la falla más grave posible en esta app. **Ningún dato se escribe sin una fuente que lo diga textualmente.**

## Pasos
1. **Ver si ya existe:** `grep -ril "<nombre comercial o activo>" data/products`.
2. **Buscar el registro** en SENASA (`argentina.gob.ar/senasa`, registro de productos fitosanitarios), en la Guía CASAFE (`casafe.org`) o en el **marbete** del fabricante. Necesitás:
   - Número de registro SENASA y si está vigente.
   - Principios activos y concentración.
   - Para cada uso: cultivo, plaga o enfermedad, dosis, unidad y momento o restricciones.
3. **Escribir** `data/products/<slug>.json` con `ProductSchema` (`src/models/product.ts`):
   ```json
   {
     "slug": "ejemplo-azoxistrobina-ciproconazole",
     "origin": "internal",
     "commercialName": "…",
     "activeIngredients": ["azoxistrobina 20%", "ciproconazole 8%"],
     "senasaRegistration": "…",
     "uses": [{ "crop": "soja", "catalogSlug": "roya-asiatica-soja", "dose": "300", "unit": "ml/ha", "notes": "…" }],
     "verification": {
       "status": "verified",
       "sources": [{ "url": "https://…", "excerpt": "cita textual donde figura la dosis" }],
       "checkedAt": "2026-11-26"
     }
   }
   ```
   - `catalogSlug` tiene que existir en `data/catalog/`.
   - `excerpt` es la cita **textual** de la dosis o el uso, no un resumen.
   - `expiresAt` no se escribe: lo calcula el seed con `PRODUCT_VERIFICATION_TTL_DAYS`.
4. **Si un dato no aparece en ninguna fuente:**
   - No lo completes.
   - Si es la dosis, el uso no se carga.
   - Si no hay registro SENASA vigente (por ejemplo, el producto solo tiene marbete de otro país), igual se carga, con `status: "not_found"`, y se explica en el PR. La app lo muestra con aviso. La dosis tiene que salir textual de ese marbete.
5. **Validar:** `bun run check`.
6. **PR:** usá `feat(products): <nombre>`, con el link a cada fuente, y pedile al agrónomo que confirme las dosis.

## Reglas
- Nunca deduzcas una dosis de otro producto con el mismo activo ni de otro cultivo.
- No cambies la lógica de verificación (`src/lib/ai/verify-product.ts`) desde esta skill. Eso corresponde a `prompt-change`.
