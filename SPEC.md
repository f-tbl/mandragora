# Mandrágora — Especificación

Sistema con IA que diagnostica enfermedades, plagas y carencias en cultivos de Argentina a partir de fotos y síntomas, y recomienda el manejo con productos y dosis verificados.

- **Hackatón:** 1 semana · equipo de 2-3 personas (dev + agrónomo)
- **Stack:** Next.js (App Router, TypeScript, Server Actions) · MongoDB (driver nativo + Zod) · Claude API (`@anthropic-ai/sdk`) · Tailwind + shadcn/ui · web mobile-first
- **Deploy:** Railway o Render (servidor Node persistente) + MongoDB Atlas
- **Idioma de la app:** español neutro

---

## 1. Usuarios y acceso

| Rol | Credenciales | Puede |
|---|---|---|
| `user` | `APP_USER` / `APP_PASSWORD` en `.env` | Diagnosticar, ver su historial, dar feedback, cargar campos y lotes |
| `admin` | `ADMIN_USER` / `ADMIN_PASSWORD` en `.env` | Lo mismo que `user`, como cuenta separada (cada rol ve solo sus datos). No hay panel de administración |

- Login con formulario → cookie de sesión HTTP-only firmada con `SESSION_SECRET` (HMAC, dura 30 días).
- Login y logout son Server Actions (§9); el formulario funciona incluso sin JS. El servidor responde con redirecciones y, si se entró desde otra ruta, vuelve a ella (`?next=`, solo rutas internas).
- Un proxy (`src/proxy.ts`, el ex middleware de Next 16) protege todas las rutas excepto `/login`.
- El proxy no alcanza: **cada Server Action verifica la sesión y el rol por su cuenta** (`requireSession()`), porque una action se puede invocar desde cualquier página.
- No hay registro ni gestión de usuarios.
- Simplificación de hackatón: todos los que entran con `APP_USER` comparten la misma cuenta, así que ven el mismo historial y los mismos campos.

---

## 2. Alcance del catálogo

**Cultivos del MVP:** soja, maíz, trigo y vid.

**Tipos de problema** (campo `type`): `enfermedad` · `plaga` · `carencia` · `fitotoxicidad` · `maleza` · `abiotico` (daños por clima, suelo, toxicidades del suelo y trastornos fisiológicos, genéticos o mecánicos). Las plantas parásitas (cuscuta) van como `maleza` y los vertebrados como `plaga`.

**Tamaño inicial:** ~20 entradas por cultivo; soja se amplía a partir del relevamiento de `.raw/soja.csv`, sin los agentes no citados en Argentina. Claude genera un borrador con fuentes citadas y el agrónomo del equipo lo valida. Una entrada solo se usa en diagnósticos si `reviewed: true`.

**Clima que favorece el problema** (campos `temperature` y `humidity`, `src/config/climate.ts`): categorías en vez de grados, para poder compararlas con el clima que carga el usuario y con el clima de la zona (§7). Las dos son listas (un problema puede darse con más de un clima) y quedan vacías si ninguna fuente lo dice; los grados citados siguen en `conditions`.
- `temperature`: `frio` (media menor a 15 °C) · `templado` (media de 15 a 25 °C) · `calido` (media mayor a 25 °C). Las heladas (mínima ≤ 0 °C) y el calor extremo (máxima ≥ 35 °C) son marcas aparte del resumen de §7, no categorías: ninguna enfermedad necesita una helada para aparecer.
- `humidity`: `alta` (lluvias, rocío, mojado foliar o suelo saturado) · `baja` (sequía o suelo seco).
- Equivalencias con el formulario (§3.1): `heladas` → `frio`, `calor` → `calido`, `lluvias` y `humedad-alta` → `alta`, `sequia` → `baja`.
- Como el contexto del campo, es un factor de riesgo en la etapa C: nunca justifica un candidato que no coincide con lo observado, y una entrada sin datos de clima no se descarta por el clima. No suma puntaje en la preselección (B).

**Aprobación:** no hay panel de administración. El agrónomo aprueba una entrada en el JSON (`reviewed: true` y `reviewedBy`) en un PR, y el JSON de `data/` es la única fuente de verdad del catálogo.

**Semilla:** `bun run seed` carga `data/catalog/` y `data/products/` en Mongo. Las entradas se insertan o se actualizan desde el JSON, incluido `reviewed`. Solo para probar en local, `bun run seed --approve-local` marca como aprobadas las entradas que no lo están, con `reviewedBy: "seed --approve-local"`, y se niega a correr si `MONGODB_URI` no apunta a `localhost`; esa aprobación no cuenta como la del agrónomo. Los productos se insertan solo si su `slug` no existe, y `expiresAt` se calcula como `checkedAt + PRODUCT_VERIFICATION_TTL_DAYS`.

---

## 3. Flujo de diagnóstico

```
[1. Carga] → [2. Validación] → [3. Análisis IA] ⇄ [4. Preguntas / pedido de fotos] → [5. Resultado] → [6. Feedback]
```

### 3.1 Carga (cliente): pantalla de chat
La carga es una conversación, no un formulario: arriba se eligen el cultivo y el campo (dos selects lado a lado, fuera de "Agregar detalles"), abajo hay un compositor (fotos + texto) y las respuestas de Claude (pasos, preguntas y resultado) aparecen como mensajes en el hilo.

- **Cultivo** (obligatorio): soja | maíz | trigo | vid. Lo elige el usuario en un select; la app recuerda el último usado (`localStorage`). No se detecta con IA: el catálogo y el prefijo cacheado del prompt dependen del cultivo, y el usuario siempre sabe qué sembró. Claude lo valida (§3.3).
- **Fotos:** de 0 a 5. Se redimensionan en el cliente (lado mayor 1568 px, JPEG con calidad 0,8) antes de subirlas.
  - Sin fotos se puede seguir, pero con un aviso visible: *"Sin fotos el diagnóstico es menos preciso"*.
- **Formulario guiado** (todo opcional, oculto detrás de "Agregar detalles" en el compositor; Claude también puede pedir campos puntuales, §3.4):
  - Órgano afectado: hoja (haz / envés), tallo, raíz, espiga / mazorca / vaina / racimo, planta entera.
  - Color de la lesión (chips múltiples).
  - Tipo de síntoma: manchas, pústulas, amarillamiento, marchitez, necrosis, deformación, polvillo, presencia de insectos.
  - Distribución en el lote: plantas aisladas, manchones, generalizada, bordes.
  - Estado fenológico (por cultivo; ej. soja V/R, trigo Zadoks simplificado).
  - Clima reciente: lluvias, humedad alta, heladas, calor, sequía.
- **Texto libre** (opcional).
- **Ubicación GPS** (se agrega por defecto: al abrir el chat se pide permiso al navegador; el estado está en "Agregar detalles", donde se puede quitar antes de enviar. Más adelante será una opción de configuración).
- **Campo y lotes** (opcional, §6.1 y §6.2): si el GPS cae dentro de un lote, quedan preseleccionados ese lote y su campo; si cae dentro del campo pero fuera de sus lotes, solo el campo. Si no, se elige el campo en el select de arriba, junto al cultivo, y, dentro de él, uno o más lotes (chips múltiples), o se deja sin campo. El diagnóstico funciona igual sin campo ni ubicación. El cultivo del lote no reemplaza la elección del cultivo del diagnóstico.

### 3.2 Validación (servidor)
- Zod sobre todo el input; límite de 5 fotos, tamaño máximo por foto y solo tipos MIME de imagen.
- Límite diario `MAX_DIAGNOSES_PER_DAY`, **global** (suma todos los usuarios): al superarlo, la Server Action devuelve un error con un mensaje claro y no llama a Claude.
- Las fotos se guardan en **MongoDB GridFS**.

### 3.3 Análisis con IA (pipeline por etapas)
Cada ronda pasa por tres etapas, y al terminar se suma una cuarta. Todas las llamadas reciben el **caso completo**: todas las fotos (las iniciales y las que se sumaron en cada ronda), el formulario, el texto libre y las preguntas y respuestas de las rondas anteriores.

```
ronda n:  [A. Extracción] → [B. Preselección] → [C. Diagnóstico] ─needs_info→ usuario responde → ronda n+1
                                                     │ fuera_de_lista → C otra vez con el catálogo completo
                                                     └ final → [D. Manejo]
```

**A. Extracción (Claude, sin catálogo).** Describe lo que se observa sin hipótesis previas: no ve el catálogo para no describir lo que espera encontrar. Devuelve:
- `photoCheck`: `ok` | `sin_fotos` | `no_es_planta` | `cultivo_distinto` (con `detectedCrop`). Con `no_es_planta` o `cultivo_distinto` el diagnóstico termina como `rejected` y no se hacen las demás llamadas.
- `findings[]`: un hallazgo por síntoma, con `organ`, `symptomType` y `colors` en los **valores cerrados** de `src/config/form-options.ts` (los mismos que usa el catálogo), una descripción libre, la confianza (`alta` | `media` | `baja`) y el origen (`foto` | `usuario`).
- `organisms` (insectos, larvas, ácaros, telas visibles), `notVisible` (lo que no se puede evaluar, ej. "no se ve el envés") y un `summary` neutro.

**B. Preselección (código, sin IA, `src/lib/ai/shortlist.ts`).** Ordena las entradas `reviewed: true` del cultivo por puntaje: coincidencia de órgano y tipo de síntoma pesa 2, de color pesa 1, y cada coincidencia se pondera por la confianza del hallazgo (alta 1, media 0,6, baja 0,3; lo cargado en el formulario cuenta como 0,8). Pasan las **10** mejores con puntaje > 0, más los `lookAlikes` de las 5 primeras, más la preselección de la ronda anterior (la lista nunca pierde candidatos entre rondas). Es un ranking pensado para no perder la entrada correcta, no un filtro estricto. Si el cultivo tiene 10 entradas o menos, o nada suma puntaje, pasa el catálogo completo.

**C. Diagnóstico (Claude).** Recibe el caso, la extracción y las entradas preseleccionadas con su descripción completa. Responde con **structured output** en uno de estos estados:

| `status` | Significado |
|---|---|
| `rejected` | La foto no es una planta, el cultivo no coincide con el elegido ("parece maíz, no soja"), o nada del catálogo coincide ("No identificado"). Devuelve el motivo. Con `cultivo_distinto` devuelve además `detectedCrop` (uno de los 4 o `null`), y el chat ofrece "Cambiar a <cultivo>", que reenvía lo cargado con ese cultivo como un diagnóstico nuevo. |
| `needs_info` | La información adicional cambiaría el diagnóstico. Devuelve `askFields` (campos del formulario guiado que faltan, ej. `phenology`; las opciones salen de `src/config/form-options.ts`, no de la IA), hasta 3 `questions` libres con opciones sugeridas y/o `photoRequests` (ej. "foto del envés de la hoja"). |
| `fuera_de_lista` | Ninguna entrada preseleccionada coincide, pero podría haber otra en el catálogo. **Red de seguridad:** se repite C una vez con el catálogo completo del cultivo, ya sin esta opción. |
| `final` | Diagnóstico terminado: de 1 a 3 candidatos (§3.5). |

Si el diagnóstico tiene campo, C recibe además el **contexto del campo** (§6.1): los diagnósticos anteriores de ese campo y de sus lotes, y los casos cercanos, con la consigna de usarlos como indicio y no como prueba. Si tiene ubicación (GPS o campo), recibe también el **clima de la zona** (§7). La preselección (B) no cambia: ni el historial ni el clima suman puntaje, para que un problema repetido no tape uno nuevo.

**D. Manejo (Claude, solo con `final`).** Recibe el caso resumido, la entrada ganadora completa (prácticas, condiciones), los otros candidatos y **solo los productos con un uso registrado para esa entrada y ese cultivo**. Redacta el procedimiento (prácticas ordenadas: monitoreo, umbral, momento de aplicación) y elige productos por `productId` con una nota opcional. Si la llamada falla, el resultado sale igual con las prácticas del catálogo y todos los productos asignados, sin notas.

- **Progreso:** la Server Action devuelve un async generator que emite los pasos a medida que pasan: *Subiendo fotos → Analizando fotos y síntomas → Buscando en el catálogo → Diagnosticando (→ Revisando el catálogo completo) → Redactando el manejo*. Al final llega el resultado estructurado completo (`{type: "result"}`) o un error (`{type: "error"}`). Si Claude devolvió `needs_info`, el diagnóstico queda `pending` y el resultado trae `pendingRound` (preguntas, campos y fotos pedidas) para que el chat las muestre.

### 3.4 Preguntas y pedido de fotos
- Las preguntas aparecen como un mensaje de Claude en el chat: los `askFields` y las `questions` como chips, y los `photoRequests` como pedidos de foto. Se responde con el mismo compositor (texto y fotos); "Saltear" envía sin respuestas.
- El usuario puede responder todas, algunas o ninguna, y sumar las fotos pedidas o saltear ese paso.
- Con lo que haya se corre una ronda nueva completa desde la etapa A, con el caso acumulado (fotos releídas de GridFS). Las respuestas se guardan en `rounds[].answers`; `form` queda como se cargó al inicio.
- **Rondas:** lo sugerido son **2** (una sola tanda de preguntas). Desde la ronda 2, el prompt le indica a Claude que ya pasó lo sugerido y que solo vuelva a preguntar si la respuesta es imprescindible para distinguir entre candidatos. El tope duro es **4** rondas (`MAX_ROUNDS`): en la cuarta, el schema no admite `needs_info`, así que Claude está obligado a devolver `final` o `rejected`. El corte lo garantiza el servidor eligiendo el schema, no el prompt.

### 3.5 Resultado (`final`)
**Modo de respuesta:** cada diagnóstico se puede ver en modo **simple** (por defecto, lenguaje claro) o **técnico** (nombre científico, agente causal, detalle de principios activos). El cambio es un toggle en la vista de resultado; no hace falta volver a consultar a la IA, porque la respuesta trae ambos niveles.

- **Top 3 candidatos**, cada uno con:
  - `catalogId`, `confidence` (0-100) y `matchReasons` (qué coincide).
  - `differentiators`: en qué se distingue de los otros candidatos.
  - Texto `simple` y texto `technical`.
- **Manejo** del candidato principal:
  - Prácticas: monitoreo, umbral, rotación, momento de aplicación.
  - Productos: **Claude solo devuelve `productId`** (de la lista que recibió) y, si quiere, una nota breve. El servidor descarta los IDs que no estén en esa lista y completa desde Mongo el principio activo, el producto comercial, la dosis, la unidad, el cultivo y la plaga registrados, la fuente y el estado de verificación. Así la dosis nunca sale del texto de la IA. **La IA nunca inventa productos ni dosis.**
  - El servidor también descarta cualquier `catalogId` que no pertenezca a las entradas `reviewed: true` del cultivo.
  - Los productos no verificados se muestran con un aviso destacado.
- **Casos cercanos:** resumen agregado (§6).
- **Clima de la zona:** el resumen de los últimos 14 días, si se tuvo en cuenta (§7).
- **Disclaimer fijo:** *"Herramienta de apoyo. Confirma el diagnóstico y la aplicación con un ingeniero agrónomo y respeta el marbete del producto."*
- **Fuera de catálogo:** si nada coincide, Claude devuelve `rejected` con el motivo "No identificado" (no es un `final`) y se sugiere consultar a un profesional. Nunca se diagnostica algo que no esté en el catálogo.

### 3.6 Feedback
En cada resultado, el usuario elige 👍 / 👎. Si elige 👎, puede indicar el diagnóstico correcto (del catálogo) y agregar un comentario. No hay revisión en la app: el equipo convierte los casos corregidos en casos del eval (skill `eval-case`).

---

## 4. Modelo de IA

- Modelo: `claude-opus-5-5` (fijo).
- `output_config.effort: "high"` para diagnóstico.
- Structured outputs con `client.messages.parse` + `zodOutputFormat`.
- **Fallbacks del lado del servidor** habilitados (`server-side-fallback-2026-07-01`, `fallbacks: "default"`), y manejo de `stop_reason: "refusal"`.
- Prompt caching: cada etapa (extracción, diagnóstico, manejo) tiene su system prompt fijo con el **breakpoint de caché**; todo lo que cambia entre requests (catálogo preseleccionado, productos, caso) va después. Como el catálogo ya no es fijo por cultivo, lo que se cachea es solo el system prompt de cada etapa.
- `effort: "high"` en las tres etapas: se prioriza la calidad sobre la latencia y el costo (3 o 4 llamadas por ronda).
- Se registran `usage` (tokens de entrada/salida/caché) por llamada, con la etapa (`step`), para calcular el costo por diagnóstico.

---

## 5. Productos y verificación

### 5.1 Fuentes de productos
Todos los productos son **internos**: los carga el equipo en `data/products/` (skill `add-product`) desde fuentes revisadas, y el seed los sube a Mongo. El usuario no carga productos propios. Todos los roles ven los mismos productos.

### 5.2 Verificación
- **Cuándo:** cuando un diagnóstico va a usar un producto `pending` o con la verificación vencida. Claude busca en la web con `web_search` + `web_fetch`, limitado a:
  - Fuentes oficiales: `argentina.gob.ar` (SENASA), `inta.gob.ar`, `casafe.org`.
  - Sitios de fabricantes: lista editable en `src/config/verification-domains.ts`.
- **Qué verifica:** que el registro SENASA esté vigente, que el producto esté registrado para ese cultivo y esa plaga o enfermedad, y que la dosis coincida con el marbete.
- **Resultado guardado:**
  - `verification.status`: `verified` | `mismatch` | `not_found`.
  - `verification.sources[]`: URL + fragmento citado.
  - `verification.checkedAt` y `verification.expiresAt = checkedAt + PRODUCT_VERIFICATION_TTL_DAYS`.
- **Si no se verifica** (`mismatch` o `not_found`): el producto **se usa con aviso** visible en el resultado.
- **Vencimiento o pendiente:** primero se re-verifica y recién después se diagnostica. Esto aparece como paso extra en el progreso.
- **Carga:** fuente obligatoria (cita textual de la dosis). Quedan `verified` si tienen registro SENASA vigente para ese uso. También se cargan productos **sin registro SENASA** (por ejemplo, con marbete de otro país): el productor puede usarlos igual, pero quedan con `not_found` y se muestran con el aviso. La dosis siempre sale de una fuente que la diga textualmente; nunca se deduce.

---

## 6. Casos cercanos y campos (privacidad)

- Cada diagnóstico con GPS guarda `location` (GeoJSON Point, índice `2dsphere`). Si no tiene GPS pero sí campo, se guarda el centroide del primer lote elegido o, si no eligió lotes, el del campo.
- El usuario configura el **radio** (km) y la **ventana** (días) con sliders. Los valores por defecto están en `.env` (`NEARBY_DEFAULT_RADIUS_KM`, `NEARBY_DEFAULT_DAYS`).
- Se consultan con `$geoNear` los diagnósticos `final` dentro del radio y la ventana, agrupados por diagnóstico principal.
- **Lo único que se muestra es el resumen agregado:** *"3 casos de roya asiática a menos de 50 km en los últimos 30 días"*.
- **Nada que llegue al cliente lleva coordenadas** (ni lo que devuelve una Server Action ni las props de un Client Component), ni siquiera las del propio usuario en el historial. **Única excepción:** el contorno de los campos y lotes propios (§6.1, §6.2), que hace falta para dibujarlos en el mapa. Nunca se muestran en un mapa los diagnósticos ni los casos cercanos.
- El resumen también se pasa a Claude como contexto, con la consigna de usarlo como indicio y no como prueba.

### 6.1 Perfiles de campo
El usuario marca sus campos en un mapa y los divide en lotes (§6.2). Cada campo tiene un perfil con su historial para dar contexto a los diagnósticos siguientes.

- **Mapa:** [Leaflet](https://leafletjs.com) con teselas de OpenStreetMap (gratis, sin API key). El contorno se dibuja tocando el mapa punto por punto (con "Deshacer" y "Borrar"), sin plugins: cada vértice se puede arrastrar y los puntos intermedios agregan un vértice entre dos. En el celular el mapa pasa a pantalla completa para dibujar. Cada campo se pinta según su cultivo, con su nombre y superficie encima (los nombres se ocultan al alejarse). Leaflet se carga solo en `/campos` (import dinámico dentro de un efecto, sin SSR), así no pesa en el chat. Con la capa satelital de Esri World Imagery (gratis con atribución) se ven mejor los límites de los lotes. Hay un buscador de localidades con Nominatim (gratis, con su política de uso: máximo 1 pedido por segundo y User-Agent propio).
- **Crear un campo:** se dibuja el contorno como polígono (máximo 200 vértices, sin autointersecciones; lo valida el servidor con Zod y una verificación geométrica) y se carga el nombre y notas libres; el cultivo va en cada lote (§6.2). El servidor calcula la superficie (ha) y el centroide. Se puede editar el contorno y los datos, o borrar el campo; los diagnósticos asociados conservan su `fieldId` pero dejan de mostrarse en un perfil.
- **Asociación con el diagnóstico (§3.1):** el chat manda `field`: `auto` (por defecto), `none` o el id de un campo, y `lots`: ids de lotes de ese campo (0 o más). Con `auto`, el servidor busca con `$geoIntersects` el lote del rol que contiene el GPS y toma su campo; si no cae en un lote, busca el campo. Si hay dos superpuestos, elige el de menor superficie. Así el chat no necesita la geometría. Un id de un campo de otro rol, o un lote que no es de ese campo, devuelve error.
- **Campos vecinos (factor de riesgo):** son los campos de **cualquier rol** (propios o de otros productores). La distancia que cuenta **depende del problema**: cada entrada del catálogo tiene un nivel de dispersión (`spread`), y un caso de un campo vecino solo suma si ese campo está dentro de la distancia de su nivel (`src/config/spread.ts`):

  | `spread` | Distancia | Ejemplos |
  |---|---|---|
  | `ninguna` | 0 km (no cuenta) | carencias, herbicidas residuales, quemadura por azufre, problemas de suelo o semilla (nematodos, podredumbres de raíz, carbonosa, *Phytophthora*, caries) |
  | `corta` | 1 km | manchas foliares por rastrojo, bacterias, ácaros, cochinillas, plagas de suelo, babosas, deriva de hormonales |
  | `media` | 5 km | insectos voladores (orugas, chinches, trips, pulgones, *Lobesia*), oídios, peronóspora, *Botrytis*, fusariosis, virus por pulgones |
  | `larga` | 30 km | royas (las esporas viajan cientos de km con el viento), chicharrita y sus enfermedades, *Delphacodes*, tucuras, oruga militar |

  Los valores son un punto de partida: **los revisa el agrónomo**. La distancia es de borde a borde (0 si los campos se tocan o se superponen) y se calcula en el servidor: los candidatos se buscan con `$nearSphere` desde el centroide, sumando la distancia del centroide al vértice más lejano. Sus diagnósticos `final` de los últimos `FIELD_NEIGHBOR_DAYS` (365 por defecto) se agrupan por candidato principal: nombre, tipo, cultivos, cantidad de casos, cantidad de campos, distancia de dispersión y fecha del último. Una entrada sin `spread` (borrada o anterior al cambio) usa `ninguna` si es carencia, fitotoxicidad o abiótico, y `corta` si no. **Nunca salen el nombre, el id ni las coordenadas de un campo vecino**, porque puede ser de otro productor.
- **Perfil del campo** (`/campos/[id]`):
  - Mapa con el contorno del campo y de sus lotes, superficie y notas; la lista de lotes con su cultivo.
  - **Enfermedades pasadas:** los diagnósticos `final` del campo, del más reciente al más viejo, con el candidato principal, los lotes, la fecha y el feedback (si el usuario marcó 👎 y corrigió, se muestra la corrección). Cada uno enlaza a su detalle. Se pueden filtrar por lote.
  - **Riesgo por campos vecinos:** el resumen agregado de los campos vecinos ("Chicharrita del maíz: 3 casos en 2 campos vecinos a menos de 30 km, último: 12 nov 2026"). Nunca muestra puntos ni coordenadas ajenas.
  - Un botón "Diagnosticar en este campo" abre el chat con el campo preseleccionado.
- **Contexto para el diagnóstico (§3.3, etapa C):** se arma en el servidor y se pasa como texto, sin coordenadas:
  - Hasta 5 diagnósticos `final` del campo de los últimos 3 años (candidato principal, cultivo, lotes, fecha), primero los de los mismos lotes del caso.
  - Hasta 8 problemas de los campos vecinos, con su id del catálogo.
  - Las notas del campo y el cultivo y las notas de los lotes elegidos.
  - El system prompt de la etapa C le indica a Claude que lo use como **factor de riesgo**: sube la confianza o desempata entre candidatos que además coinciden con lo observado, y se menciona en `matchReasons`. Nunca justifica un candidato que no coincide con las fotos. Un problema de otro cultivo cuenta solo si también afecta al cultivo del caso.
  - **Preselección (etapa B):** los problemas del campo y de los vecinos no suman puntaje, pero entran a la lista aunque queden fuera del top 10, siempre que coincidan con algo observado (puntaje > 0).
  - El contexto se guarda en `result.fieldContext` y el resultado lo muestra ("Se tuvo en cuenta como factor de riesgo: …"). Si falla la carga del contexto, el diagnóstico sigue sin él.
- **Privacidad:** cada rol ve solo sus campos y lotes. Como todos los `user` comparten cuenta (§1), comparten también los campos.

### 6.2 Lotes
Un campo se divide en **lotes**: la unidad que se siembra y se diagnostica. El historial se ordena por campo y cada diagnóstico refiere a uno o más lotes de ese campo.

- **Crear un lote** (desde el perfil del campo): se dibuja su contorno en el mismo mapa, con las mismas reglas que el campo (máximo 200 vértices, sin autointersecciones) y además **dentro del contorno del campo** (lo valida el servidor). Se carga el nombre, el cultivo actual (opcional, uno de los 4) y notas. El servidor calcula superficie y centroide. Los lotes de un campo no se pueden superponer entre sí.
- **Editar o borrar:** igual que el campo. Al borrar un lote, los diagnósticos conservan su id en `lotIds` pero el lote deja de mostrarse; al borrar un campo se borran sus lotes. Si se edita el contorno del campo y un lote queda afuera, el servidor rechaza el cambio.
- **Campo sin lotes:** es válido; el diagnóstico queda asociado solo al campo (`lotIds` vacío).
- **Historial** (`/diagnosticos`, en el menú debajo de "Diagnosticar"): agrupado por campo, del más reciente al más viejo, con un grupo "Sin campo" al final para los diagnósticos sin campo o cuyo campo se borró. Cada diagnóstico muestra su resultado (o "No identificado" / "En curso"), cultivo, fecha y sus lotes. Muestra los últimos 200.
- **Campos vecinos:** el riesgo por vecinos (§6.1) se sigue calculando por campo, no por lote.

### 6.3 Riesgo (`/riesgo`)
Una pantalla en el menú, debajo de "Mis campos", que junta para todos los campos del rol el riesgo por campos vecinos que hoy está en cada perfil.

- **Alertas de campos cercanos:** el mismo cálculo de campos vecinos (§6.1: campos de cualquier rol, distancia según el `spread` de cada problema, anónimo) se corre para cada campo propio y se agrupa por problema. Cada alerta muestra el nombre, tipo, cultivos, la distancia de dispersión, la fecha del último caso y **qué campos propios** tienen casos a su alcance ("El Bajo: 3 casos en 2 campos vecinos"). Nunca sale el nombre, el id ni la ubicación de un campo vecino.
- **Activas:** las que tienen un caso en los últimos `ALERT_ACTIVE_DAYS` (30, `src/config/spread.ts`) van primero, con el aviso "mantente alerta y revisa tus lotes" y un botón para diagnosticar en ese campo. Las más viejas (hasta `FIELD_NEIGHBOR_DAYS`) quedan plegadas en "Casos anteriores".
- **Clima de cada campo:** cada campo propio muestra el clima de su zona (§7) en el centroide: temperatura media de los últimos 14 días con su categoría (`frio`, `templado` o `calido`, §2), mínima y máxima, lluvia y días con lluvia, humedad media, horas con humedad ≥ 90 %, heladas y días de calor si los hubo, y aparte los últimos 3 días. Si Open-Meteo falla, el campo lo dice y la pantalla sigue.
- **Clima que favorece un problema:** el clima de la zona coincide con una entrada del catálogo cuando coincide en todo lo que la entrada indica (`temperature`, `humidity` o las dos, §2), y la entrada indica al menos una de las dos. Si la humedad del período es intermedia (ni `alta` ni `baja`), no coincide con ninguna entrada que pida humedad.
- **En las alertas:** cada alerta dice qué clima la favorece y marca los campos propios cuyo clima actual coincide ("El clima de la zona la favorece"), salvo que el campo tenga un cultivo que el problema no afecta.
- **Qué puede aparecer con este clima:** cada campo con cultivo lista las enfermedades y plagas aprobadas de su cultivo cuyo clima coincide con el de la zona. Primero van las que además tienen casos cerca, después las que indican temperatura y humedad, y después las que se dispersan más lejos; se muestran 5 y el resto se despliega. Es un indicio para monitorear, no un diagnóstico. Un campo sin cultivo invita a cargarlo.
- **Aviso en el menú:** "Riesgo" lleva un contador de alertas activas nuevas: las que tienen un caso posterior a la última visita a `/riesgo` (se guarda en `localStorage`). Al cliente solo llegan las fechas de las alertas.

---

## 7. Clima de la zona

Si el diagnóstico tiene ubicación (`location`: el GPS o el centroide del lote o del campo, §6), el servidor trae el clima de los últimos 14 días en ese punto y se lo pasa a Claude como contexto. Sin ubicación, el diagnóstico sigue igual, sin este bloque.

- **Fuente:** [Open-Meteo](https://open-meteo.com) (`api.open-meteo.com/v1/forecast` con `past_days=14&forecast_days=0`, gratis y sin API key), datos horarios de `temperature_2m`, `relative_humidity_2m` y `precipitation`, en hora de Argentina.
- **Respaldo:** si Open-Meteo falla (límite de pedidos, timeout o error), se pide lo mismo a [NASA POWER](https://power.larc.nasa.gov) (`/api/temporal/hourly/point` con `T2M`, `RH2M` y `PRECTOTCORR`, `community=AG`, gratis y sin API key), para los 14 días anteriores a hoy. Tiene dos límites: publica con unos 2 días de atraso, así que el período queda más corto y los "últimos 3 días" son los últimos con datos, y su grilla es de unos 50 km, más gruesa que la de Open-Meteo. Usa hora solar local, que alcanza para separar los días. El resumen guarda de qué fuente salió (`source`) y la pantalla lo muestra.
- **Privacidad:** las coordenadas se redondean a 2 decimales (~1 km) antes de mandarlas. Al cliente solo llega el resumen, sin coordenadas.
- **Caché:** el resumen se cachea por punto redondeado durante horas (`"use cache"` con `cacheLife("hours")`), para no pasar los límites del plan gratis; los fallos no se cachean. Además del diagnóstico, lo usa `/riesgo` para cada campo (§6.3).
- **Resumen** (`src/lib/weather/`, se calcula en el servidor, igual para las dos fuentes): temperatura mínima, media y máxima; días con helada (mínima ≤ 0 °C) y con calor (máxima ≥ 35 °C); lluvia acumulada y días con lluvia ≥ 1 mm; humedad relativa media y horas con humedad ≥ 90 % (aproximación al mojado foliar). Se separan los últimos 3 días del resto del período.
- **Categorías** (`src/config/climate.ts`), para comparar con el catálogo (§2), sobre el período completo: `temperature` según la temperatura media (frío < 15 °C, templado 15–25 °C, cálido > 25 °C). `humidity` es `alta` con 3 h por día o más con humedad ≥ 90 % (42 h en 14 días) o con lluvia en al menos 1 de cada 4 días; `baja` con menos de 0,5 mm de lluvia por día (7 mm en 14 días) y menos de 1 h por día con humedad ≥ 90 %; si no, queda intermedia (`null`). Se usan tasas por día para que un período más corto (NASA POWER) se compare igual.
- **Cuándo:** una vez por diagnóstico, en la ronda 1, en paralelo con la extracción (no suma un paso al progreso). Las rondas siguientes reusan lo guardado. Con timeout de 5 s; si falla, el diagnóstico sigue sin clima.
- **Uso (etapa C):** va después del breakpoint de caché, como **factor de riesgo**: sube la confianza o desempata entre candidatos cuyo clima del catálogo (`temperature` y `humidity`, §2; y `conditions` cuando trae más detalle) coincide con el resumen y que además coinciden con lo observado, y se menciona en `matchReasons`. Nunca justifica un candidato que no coincide con las fotos. Si el clima que cargó el usuario en el formulario contradice los datos, se pasan los dos y Claude lo tiene en cuenta.
- Se guarda en `diagnosis.weather` y el resultado lo muestra (*"Clima de la zona, últimos 14 días: 9 días con lluvia, 62 h con humedad ≥ 90 %, mínima 11 °C"*).

---

## 8. Modelo de datos (MongoDB)


```ts
// catalog_entries
{
  _id, crops: ("soja"|"maiz"|"trigo"|"vid")[], type: "enfermedad"|"plaga"|"carencia"|"fitotoxicidad"|"maleza"|"abiotico",
  name, scientificName?, causalAgent?,
  organs: string[], colors: string[], symptomTypes: string[],
  description, conditions, temperature: ("frio"|"templado"|"calido")[], humidity: ("alta"|"baja")[] /* §2 */,
  phenology, spread: "ninguna"|"corta"|"media"|"larga" /* §6.1 */,
  lookAlikes: ObjectId[], management: { practices: string[] },
  sources: { title, url }[], reviewed: boolean, reviewedBy?, updatedAt
}

// products
{
  _id, commercialName, activeIngredients: string[], senasaRegistration?,
  uses: { crop, catalogId, dose, unit, notes? }[],
  verification: { status: "verified"|"mismatch"|"not_found"|"pending",
                  sources: { url, excerpt }[], checkedAt, expiresAt },
  createdAt
}

// diagnoses
{
  _id, role, crop, photoIds: ObjectId[] /* GridFS */,
  form: {...}, freeText?, location?: { type: "Point", coordinates: [lng, lat] }, fieldId?: ObjectId, lotIds: ObjectId[] /* lotes del campo, §6.2 */,
  weather?: { fetchedAt, from, to, summary: {...} /* §7, sin coordenadas */ },
  rounds: { extraction /* etapa A */, shortlist: string[] /* ids preseleccionados (etapa B) */,
            catalogScope: "shortlist"|"full" /* "full" si se usó la red de seguridad o pasó todo el catálogo */,
            output /* structured output de la etapa C */,
            answers?: { form: {...} /* solo los askFields respondidos */, questions: { question, answer }[],
                        freeText?, photoIds: ObjectId[] /* también están en photoIds */ } }[],
  status: "pending"|"rejected"|"final", // pending = en curso o esperando respuestas de una ronda (needs_info)
  result?: { candidates: [...], management: {...}, nearbySummary? },
  feedback?: { vote: "up"|"down", correctCatalogId?, comment? },
  usage: { step: "extraction"|"diagnosis"|"diagnosis_full"|"management", inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, costUsd }[],
  createdAt
}
// índices: diagnoses.location (2dsphere), diagnoses.createdAt, diagnoses.crop, diagnoses.fieldId, diagnoses.lotIds

// fields (§6.1)
{
  _id, role: "user"|"admin", name, notes?,
  boundary: { type: "Polygon", coordinates: [[lng, lat][]] }, // anillo cerrado, sin huecos
  centroid: { type: "Point", coordinates: [lng, lat] }, areaHa,
  createdAt, updatedAt
}
// índices: fields.boundary (2dsphere), fields.role

// lots (§6.2)
{
  _id, role, fieldId: ObjectId, name, crop?: "soja"|"maiz"|"trigo"|"vid", notes?,
  boundary, centroid, areaHa, // como fields, dentro del contorno del campo
  createdAt, updatedAt
}
// índices: lots.boundary (2dsphere), lots.fieldId
```

Los schemas Zod viven en un único lugar (`src/models/`, junto a las colecciones tipadas) y sirven para validar la entrada de las Server Actions, los documentos de Mongo y el structured output de Claude.

---

## 9. Acceso a datos (sin API REST)

La app no expone una API: **las lecturas las hacen Server Components** que consultan Mongo directo, y **las escrituras son Server Actions** en un `actions.ts` dentro de la ruta que las usa (si las usan varias rutas, en el segmento padre común). Cada action: verifica sesión y rol → valida con Zod (`src/models`) → llama al controller de `src/controllers` → devuelve un objeto serializable (sin documentos de Mongo crudos ni coordenadas).

**Lecturas (Server Components)**

| Pantalla | Datos |
|---|---|
| Inicio = nuevo diagnóstico (`/`; `/diagnosticos/nuevo` redirige acá) | Ids y nombres de los campos del rol, sin contorno. La primera vez muestra "Cómo funciona" hasta que se cierra o se envía el primer diagnóstico (se recuerda en `localStorage`) |
| Historial (`/diagnosticos`) y detalle (`/diagnosticos/[id]`) | Diagnósticos del rol agrupados por campo, con sus lotes, sin `location` |
| Productos | Productos internos (solo lectura) |
| Riesgo (`/riesgo`) | Alertas de campos vecinos agrupadas por problema, con los campos propios afectados, y el resumen del clima de la zona de cada campo (§6.3, §7). Sin coordenadas ni datos de campos ajenos |
| Campos (`/campos`, `/campos/[id]`) | Campos y lotes del rol con su contorno; en el perfil, diagnósticos del campo (sin `location`) y resumen de casos cercanos |

**Escrituras (Server Actions)**

| Dónde vive (`src/app/…/actions.ts`) | Action | Descripción |
|---|---|---|
| `login/` | `login` | Inicia sesión (redirige; funciona sin JS) |
| `(app)/` | `logout` | Cierra sesión; la usa el layout de todas las vistas |
| `(app)/` | `createDiagnosis(formData)` | Crea el diagnóstico; devuelve un async generator con los pasos y el resultado (§3.3). Las fotos viajan en el `FormData`: `serverActions.bodySizeLimit` es 11 MB (5 fotos de hasta 2 MB) |
| `(app)/` | `answerRound(id, formData)` | Respuestas y fotos de la ronda pendiente (mismo streaming); cada ronda se responde una sola vez |
| `(app)/diagnosticos/[id]/` | `sendFeedback(id, input)` | 👍 / 👎 + corrección |
| `(app)/campos/` | `saveField(input)` · `deleteField(id)` | Crea o edita un campo (contorno, nombre, notas) y lo borra con sus lotes (§6.1) |
| `(app)/campos/` | `saveLot(fieldId, input)` · `deleteLot(id)` | Crea o edita un lote (contorno, nombre, cultivo, notas) y lo borra (§6.2) |

**Única excepción:** `GET /api/photos/:id` sirve las fotos de GridFS, porque un `<img>` necesita una URL. Solo sirve fotos de un diagnóstico que el rol de la sesión puede ver.

**Componentes.** Los componentes de una ruta van en una carpeta `_components/` (privada: no genera rutas) dentro del segmento más alto que los usa: si los usan `diagnosticos/`, `diagnosticos/nuevo/` y `diagnosticos/[id]/`, van en `diagnosticos/_components/`; si solo los usa `nuevo/`, en `diagnosticos/nuevo/_components/`. Cuando un componente pasa a usarse en otra rama, se sube al padre común. `src/components/` queda para lo que usa toda la app (shadcn en `components/ui`).

---

## 10. Variables de entorno

```
ANTHROPIC_API_KEY=
MONGODB_URI=
SESSION_SECRET=
APP_USER=            APP_PASSWORD=
ADMIN_USER=          ADMIN_PASSWORD=
MAX_DIAGNOSES_PER_DAY=100
PRODUCT_VERIFICATION_TTL_DAYS=90
NEARBY_DEFAULT_RADIUS_KM=50
NEARBY_DEFAULT_DAYS=30
FIELD_NEIGHBOR_DAYS=365
```

---

## 11. Testing

- **Unit (Vitest):**
  - Vencimiento y re-verificación de productos.
  - Agregación de casos cercanos y que la respuesta no contenga coordenadas.
  - Campos: validación del polígono, superficie y centroide, asociación por GPS (dentro, fuera, campos superpuestos), que un rol no vea campos ajenos, que el resumen de vecinos no lleve ids ni coordenadas de otros campos, el contexto del campo en el prompt y la preselección con problemas de riesgo.
  - Lotes: contorno dentro del campo, sin superposición entre lotes, asociación por GPS (lote, campo sin lote, ninguno), lote de otro campo rechazado y diagnóstico sin campo ni ubicación.
  - Clima: resumen (heladas, horas de humedad ≥ 90 %, lluvia), redondeo de coordenadas, fallo o timeout sin cortar el diagnóstico y bloque de clima en el prompt.
  - Límite diario.
  - Schemas Zod.
  - Armado del prompt (filtra catálogo no revisado).
  - Preselección del catálogo (puntaje, `lookAlikes`, unión con la ronda anterior, catálogo completo como fallback).
  - Corte de rondas (`MAX_ROUNDS`) y red de seguridad (`fuera_de_lista`).
- **Eval de diagnóstico:** un set de fotos etiquetadas por el agrónomo (objetivo: ≥5 por cultivo) en `eval/`. El script `bun run eval` mide el acierto top-1 y top-3, el porcentaje de `rejected` correctos y el **recall de la preselección** (cuántas veces la entrada correcta quedó en la lista de la etapa B), y guarda el reporte. Se corre antes de cada cambio de prompt, porque consume créditos de la API.

---

## 12. Plan de la semana

| Día | Dev | Agrónomo |
|---|---|---|
| 1 | Setup Next + Mongo + auth + schemas Zod | Valida el borrador del catálogo (soja, maíz) |
| 2 | Flujo de diagnóstico de punta a punta (sin rondas) + GridFS | Valida el catálogo (trigo, vid) + productos internos |
| 3 | Rondas de preguntas/fotos + streaming de progreso + resultado simple/técnico | Junta fotos para el eval |
| 4 | Verificación web de productos + vencimiento | Prueba diagnósticos reales y anota errores |
| 5 | Casos cercanos + perfiles de campo + lotes + feedback | Convierte el feedback corregido en casos del eval |
| 6 | Clima de la zona + historial por campo | Corre el eval y revisa resultados |
| 7 | Deploy, pulido, guion de la demo | Guion de la demo |

---

## 13. Fuera de alcance

Registro de usuarios, panel de administración (el catálogo se aprueba en `data/`), productos cargados por el usuario, PWA instalable y modo offline, ejemplos few-shot, dashboard de uso, mapa de diagnósticos o de casos cercanos (el único mapa es el de los campos propios, §6.1), alertas oficiales de SENASA/INTA en el perfil del campo, cultivos fuera de los 4 del MVP, inglés o i18n, notificaciones push, app nativa, integración con maquinaria o sensores.

## 14. Decisiones asumidas (confirmar)

- 2 rondas sugeridas, tope duro de 4 (§3.4), y hasta 3 preguntas por ronda.
- La lista de dominios de fabricantes para la verificación la arma el agrónomo.
- Hosting de Mongo: MongoDB Atlas (free tier), aunque Railway también ofrece Mongo.
- Mapa de campos con Leaflet + OpenStreetMap: la política de uso de las teselas de OSM alcanza para la demo; si la app crece, hay que pasar a un proveedor con plan gratuito (MapTiler, Stadia) que pide API key.
- El contexto del campo para Claude usa hasta 5 diagnósticos de los últimos 3 años.
- Cortes de las categorías de clima del catálogo (§2): frío < 15 °C, templado 15–25 °C y cálido > 25 °C de temperatura media. Cortes de humedad del resumen (§7), provisorios hasta que los revise el agrónomo: `alta` con ≥ 3 h/día con humedad ≥ 90 % o lluvia en ≥ 1 de cada 4 días; `baja` con < 0,5 mm/día de lluvia y < 1 h/día con humedad ≥ 90 %.
- Clima con Open-Meteo: el plan gratis es para uso no comercial; si la app pasa a producción, hay que contratar su plan pago o cambiar de proveedor. Ventana de 14 días.
