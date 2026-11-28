---
name: ui-screen
description: Crear o modificar una pantalla o componente de la PWA (Next.js App Router + Tailwind + shadcn/ui), mobile-first, con textos en español neutro y estados de carga, error, vacío y offline. Usar para cualquier trabajo de UI.
---

# Pantalla o componente

## Checklist
1. **Server Component por defecto.** Usá `"use client"` solo para interacción: cámara, formulario, toggle simple/técnico, cola offline.
2. **Componentes:**
   - Primero los de `src/components/ui` (shadcn).
   - Los propios de una ruta van en `_components/` del segmento más alto que los usa (ver AGENTS.md › Convenciones); si pasan a usarse en otra rama, se suben al padre común.
   - Si falta alguno, `bunx shadcn@latest add <componente>`.
   - No reinventes botones, inputs ni diálogos.
3. **Mobile-first:**
   - Diseñá a 360 px de ancho, para uso a pleno sol y con una mano.
   - Botones principales abajo y grandes (≥ 44 px).
   - Contraste alto y nada de texto gris claro sobre blanco.
4. **Textos:**
   - Español neutro: "Toma una foto", "Selecciona el cultivo"; sin voseo.
   - Van en el componente o en `src/config/` si se repiten.
   - Nada en inglés visible al usuario.
5. **Estados obligatorios:**
   - Carga: skeleton, o los pasos de progreso del diagnóstico.
   - Error: con una acción para reintentar.
   - Vacío: por ejemplo, historial sin diagnósticos.
   - **Offline:** banner "Sin conexión: el diagnóstico se enviará al recuperar señal". Mirá `src/lib/offline/`.
6. **Accesibilidad:**
   - `label` en todos los inputs y `alt` en las fotos.
   - Foco visible y navegación por teclado.
   - Los chips del formulario son checkboxes o toggles reales.
7. **Reglas de dominio en la UI:**
   - El disclaimer del agrónomo está siempre en el resultado.
   - Los productos no verificados llevan un aviso visible, no un tooltip.
   - Diagnosticar sin fotos muestra el aviso de baja precisión.
   - **Nunca muestres coordenadas ni mapas**, solo el resumen agregado.
   - El modo simple es el predeterminado; el toggle técnico no vuelve a llamar al servidor.
8. **Fotos:** se comprimen en el cliente antes de subirlas (`src/lib/image/compress.ts`). Usá `<input type="file" accept="image/*" capture="environment">`.
9. `bun run check`. Si cambiaste un flujo, probalo en el navegador con viewport móvil y contalo en el PR.
