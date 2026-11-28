---
name: run-eval
description: Correr el eval de diagnóstico (bun run eval) sobre eval/cases/, interpretar top-1/top-3 y rejected, y comparar con la corrida anterior. Consume créditos de la API de Claude, así que siempre hay que pedir permiso antes. Usar después de cambios de prompt o catálogo, o cuando se pida medir la precisión.
---

# Correr el eval

## 1. Pedir permiso
Antes de correr nada, decí cuántos casos hay (`ls eval/cases | wc -l`) y que cada caso hace al menos una llamada a Claude con fotos. **No corras sin un sí explícito.**

## 2. Correr
```bash
bun run eval                        # todos los casos
bun run eval --crop soja            # un cultivo
bun run eval --case <id>            # un caso
```
El reporte se guarda en `eval/reports/<fecha>-<git-sha>.json` y el resumen sale por stdout.

## 3. Qué se mide
- **top-1:** el diagnóstico principal coincide con `expected`.
- **top-3:** `expected` está entre los 3 candidatos, o el top-1 está en `acceptable`.
- **rejected correctos:** los casos con `expected: "rejected"` (no es planta, cultivo equivocado) efectivamente se rechazan.
- **No identificado:** cuántos casos terminaron así cuando no deberían.
- **Costo:** tokens y USD totales, más el porcentaje de cache read.
- Las rondas de preguntas se responden con `answers` del `case.json`. Si una pregunta no tiene respuesta, se saltea, igual que haría un usuario.

## 4. Interpretar
- Compará con el reporte anterior. Una baja de top-1 de más de 1 caso por cultivo es una regresión: decilo explícitamente.
- Para cada fallo, mirá los `matchReasons` y decidí si el problema está en el **catálogo** (falta un `lookAlike`, la descripción es pobre), en el **prompt** o en el **caso** (etiqueta dudosa, para el agrónomo).
- No ajustes el prompt para que pase un caso puntual (overfitting). Los arreglos tienen que ser generales.

## 5. Reportar
Una tabla por cultivo con top-1, top-3, rejected y costo, contra la corrida anterior, más la lista de fallos con la causa probable.
