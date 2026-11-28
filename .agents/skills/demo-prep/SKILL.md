---
name: demo-prep
description: Preparar la demo de la hackatón - datos semilla, casos de ejemplo, deploy en Railway/Render, chequeos previos y guion. Usar cuando se acerque la presentación o se pida "preparar la demo".
---

# Preparar la demo

## 1. Datos
- [ ] `bun run seed` en la base de demo: catálogo completo y productos internos.
- [ ] El agrónomo aprobó en `/admin/catalog` al menos las entradas que se van a mostrar.
- [ ] Hay diagnósticos de ejemplo con ubicación en la zona de la demo, para que aparezca el resumen de casos cercanos. Usá un script de seed de demo, no cargas manuales, y nunca con coordenadas de personas reales.
- [ ] Algún diagnóstico con 👎 corregido, para mostrar el feedback y el few-shot en el admin.
- [ ] Un producto de usuario verificado y otro no verificado (con aviso).

## 2. Casos para mostrar en vivo
Tené fotos impresas o en el celular de:
1. Un caso claro con resultado directo y confianza alta (por ejemplo, roya asiática).
2. Un caso ambiguo que dispare preguntas o el pedido de otra foto.
3. Una foto que no es de una planta, para mostrar el rechazo.
4. Un diagnóstico offline: modo avión, cargar, volver a conectar, se envía solo.
Ensayá cada caso **en el deploy**, no solo en local. Claude puede responder distinto en cada corrida, así que probalos varias veces.

## 3. Deploy (Railway/Render)
- [ ] Variables de entorno cargadas (`SPEC.md` §11), con `SESSION_SECRET` largo y contraseñas de demo nuevas.
- [ ] `MAX_DIAGNOSES_PER_DAY` alcanza para los ensayos más la demo.
- [ ] HTTPS activo (la PWA y la cámara lo requieren) y la app instalada en el celular de la demo.
- [ ] MongoDB Atlas permite la IP del servicio y existe el índice `2dsphere`.
- [ ] Hay saldo en la cuenta de la API de Claude.

## 4. Chequeos previos
- [ ] `bun run check && bun run test` en verde en `main`.
- [ ] Si hubo cambios de prompt, corré el eval **con permiso** (skill `run-eval`) y tené los números a mano para el jurado.
- [ ] Dashboard admin con datos y costo por diagnóstico visible.

## 5. Guion (5 min)
1. **Problema** (30 s): enfermedades que se detectan tarde y productores lejos del agrónomo.
2. **Demo en vivo** (3 min):
   - Caso claro.
   - Caso ambiguo con preguntas.
   - Toggle simple/técnico.
   - Productos con dosis y aviso de verificación.
   - Casos cercanos, aclarando que se protege la ubicación.
3. **Admin** (45 s): feedback del agrónomo que mejora los diagnósticos y dashboard de costos.
4. **Confianza** (30 s):
   - Catálogo validado por un agrónomo.
   - Dosis solo de fuentes SENASA y marbete.
   - Precisión medida con el eval.
5. **Cierre:** próximos pasos (más cultivos, alertas regionales).

## 6. Plan B
- Grabá un video del flujo completo por si falla la conectividad.
- Tené capturas de los resultados de los 4 casos.
