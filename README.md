<div align="center">

<img src="brand/cover.png" alt="Mandrágora: IA para la sanidad de tus cultivos" width="100%" />

### Sacá una foto. Contá lo que ves. Sabé qué tiene tu cultivo.

Diagnóstico de enfermedades, plagas y carencias en **soja, maíz, trigo y vid** con Claude,<br/>
pensado para el campo argentino y con productos y dosis que **nunca inventa la IA**.

[![Demo](https://img.shields.io/badge/▶_Probar_la_demo-mandragora-162619?style=for-the-badge)](https://mandragora-dwpb.onrender.com)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_Opus_5.5-D97757?logo=anthropic&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-000?logo=bun&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-F2C14E)

</div>

---

## 🌱 El problema

Una mancha en la hoja de soja puede ser roya asiática, mancha marrón, cancro del tallo o una carencia de potasio. Confundirlas cuesta caro: se aplica el producto equivocado, en el momento equivocado, o no se aplica nada hasta que ya es tarde. Y el agrónomo no siempre está en el lote cuando aparece el síntoma.

## 💡 La solución

**Mandrágora** es una app web mobile-first que funciona como un chat: elegís el cultivo, sacás hasta 5 fotos y contás lo que ves. Claude analiza el caso, **pregunta lo que le falta** (como haría un agrónomo) y devuelve el diagnóstico más probable, cómo distinguirlo de los parecidos y qué hacer, con productos registrados y sus dosis tomadas de fuentes verificadas.

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-home.webp" width="200" alt="Chat de diagnóstico" /><br/><sub><b>1. Contá qué ves</b></sub></td>
    <td align="center"><img src="docs/screenshots/mobile-final.webp" width="200" alt="Resultado del diagnóstico" /><br/><sub><b>2. Recibí el diagnóstico</b></sub></td>
    <td align="center"><img src="docs/screenshots/mobile-campos.webp" width="200" alt="Mapa de campos" /><br/><sub><b>3. Mapeá tus campos</b></sub></td>
    <td align="center"><img src="docs/screenshots/mobile-riesgo.webp" width="200" alt="Riesgo y clima" /><br/><sub><b>4. Anticipate al riesgo</b></sub></td>
  </tr>
</table>
</div>

---

## ✨ Qué la hace distinta

| | |
|---|---|
| 🔬 **Diagnóstico en etapas, no un prompt mágico** | Primero Claude describe lo que ve *sin* conocer el catálogo (para no ver lo que espera ver). Después el código preselecciona los candidatos y recién ahí Claude diagnostica. |
| 💬 **Pregunta como un agrónomo** | Si un dato cambia el diagnóstico (el estado fenológico, el envés de la hoja), lo pide: preguntas con opciones o una foto puntual. Dos rondas sugeridas, cuatro como tope duro. |
| 🧪 **Cero dosis inventadas** | La IA solo elige productos por ID de una lista cerrada. El principio activo, la dosis y la fuente salen de la base de datos, nunca del texto del modelo. |
| 📚 **Solo diagnostica lo que conoce** | Si nada del catálogo coincide, lo dice: *"No identificado"*. Si la foto es de otro cultivo, avisa y ofrece cambiarlo. |
| 🗺️ **Contexto del lote** | Dibujás tus campos y lotes sobre imagen satelital. Lo que se diagnosticó antes ahí suma como factor de riesgo. |
| 🌦️ **Clima de la zona** | Últimos 14 días de temperatura, lluvia y horas de humedad ≥ 90 % (Open-Meteo, con respaldo de NASA POWER) para saber qué problemas favorece el clima actual. |
| 🛰️ **Alertas de campos vecinos** | Si se diagnosticó roya a 20 km, te enterás. Cada problema cuenta hasta la distancia a la que realmente se dispersa: 0 km para una carencia, 30 km para una roya. |
| 🔒 **Privacidad por diseño** | Las alertas son anónimas y agregadas: nunca sale el nombre ni la ubicación de un campo ajeno. Hay un test que verifica que ninguna coordenada llegue al navegador. |
| 🎚️ **Simple o técnico** | El mismo resultado en lenguaje claro o con nombre científico y agente causal, con un toggle. |

---

## 🧠 Cómo funciona

```mermaid
flowchart LR
    U([📷 Fotos + síntomas]) --> A
    A["<b>A · Extracción</b><br/>Claude describe lo observado<br/><i>sin ver el catálogo</i>"] --> B
    B["<b>B · Preselección</b><br/>ranking en código<br/>órgano · síntoma · color"] --> C
    C{"<b>C · Diagnóstico</b><br/>Claude + candidatos<br/>+ campo + clima"}
    C -- needs_info --> Q[/"❓ Preguntas o<br/>pedido de fotos"/] --> A
    C -- fuera_de_lista --> F["🛟 Red de seguridad<br/>catálogo completo"] --> C
    C -- final --> D["<b>D · Manejo</b><br/>prácticas + productos<br/>de una lista cerrada"]
    C -- rejected --> R([No identificado])
    D --> OK([✅ Top 3 + qué hacer])
```

- **Structured outputs** con schemas Zod: lo que devuelve Claude se valida igual que cualquier entrada externa.
- **Una sola fuente de verdad**: los mismos schemas de `src/models` validan formularios, documentos de Mongo y respuestas del modelo.
- **Prompt caching** del system prompt de cada etapa y registro de tokens por llamada, para medir el costo de cada diagnóstico.
- **Progreso en vivo**: la Server Action es un async generator que va mostrando *Analizando fotos → Buscando en el catálogo → Diagnosticando → Redactando el manejo*.

---

## 🌾 Catálogo

**205 problemas** redactados con fuentes citadas, y **42 productos fitosanitarios** con su registro SENASA, principios activos y dosis.

| Cultivo | Entradas | | Tipo | Entradas |
|---|---:|---|---|---:|
| 🫘 Soja | 104 | | 🍄 Enfermedades | 79 |
| 🌽 Maíz | 35 | | 🐛 Plagas | 64 |
| 🌾 Trigo | 41 | | 🧪 Carencias | 29 |
| 🍇 Vid | 25 | | ⚠️ Fitotoxicidad | 20 |
| | | | 🌿 Malezas | 7 |
| | | | ⛈️ Daño abiótico | 6 |

Cada entrada trae órganos afectados, colores y tipos de síntoma (para la preselección), parecidos con los que se confunde, el clima que la favorece, cuánto se dispersa y las prácticas de manejo. El catálogo vive como JSON en [`data/`](data/) y cada cambio pasa por la revisión de un ingeniero agrónomo en un PR.

---

## 🖥️ En escritorio

<div align="center">
<img src="docs/screenshots/desktop-riesgo.webp" alt="Pantalla de riesgo con alertas de campos cercanos y clima de la zona" width="100%" />
<br/><sub>Riesgo: alertas anónimas de campos vecinos y qué puede aparecer con el clima de cada campo</sub>
<br/><br/>
<img src="docs/screenshots/desktop-campos.webp" alt="Mapa de campos sobre imagen satelital" width="100%" />
<br/><sub>Mis campos: contornos dibujados a mano sobre imagen satelital, coloreados por cultivo</sub>
</div>

<details>
<summary><b>Ver más capturas</b></summary>
<br/>
<img src="docs/screenshots/desktop-home.webp" alt="Chat de diagnóstico con la guía de primer uso" width="100%" />
<img src="docs/screenshots/desktop-final.webp" alt="Resultado de un diagnóstico con manejo y otras posibilidades" width="100%" />
</details>

---

## 🛠️ Stack

| Capa | Tecnología |
|---|---|
| App | Next.js 16 (App Router, Server Components y Server Actions, sin API REST) · React 19 · TypeScript strict |
| UI | Tailwind CSS 4 · shadcn/ui · Leaflet + Esri World Imagery / OpenStreetMap |
| IA | Claude Opus 5.5 con `@anthropic-ai/sdk`: structured outputs, effort alto, prompt caching |
| Datos | MongoDB (driver nativo + Zod) · fotos en GridFS · índices `2dsphere` para geo |
| Clima | Open-Meteo · NASA POWER como respaldo |
| Tooling | Bun · Biome · Vitest |

---

## 🚀 Correrlo localmente

Requisitos: [Bun](https://bun.sh), Docker y una API key de Anthropic.

```bash
git clone https://github.com/f-tbl/mandragora.git
cd mandragora
bun install

cp .env.example .env      # completá ANTHROPIC_API_KEY, SESSION_SECRET y las credenciales
bun run db                # MongoDB local en Docker
bun run seed --approve-local   # carga el catálogo y los productos (aprobación solo para local)
bun run dev               # http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `bun run check` | `tsc` + Biome + valida los datos de `data/` |
| `bun run test` | Tests con Vitest (sin llamar a la API real) |
| `bun run format` | Formatea con Biome |
| `bun run db:down` | Baja el Mongo local |

La especificación completa del producto está en [`SPEC.md`](SPEC.md).

---

## 📁 Estructura

```
src/
  app/            rutas: chat de diagnóstico, historial, campos, riesgo, login
  controllers/    lógica de negocio por recurso
  models/         schemas Zod + colecciones de Mongo (única fuente de verdad)
  lib/ai/         cliente Claude, prompts, preselección y pipeline de diagnóstico
  lib/weather/    clima de la zona (Open-Meteo / NASA POWER)
  lib/geo/        polígonos: validación, superficie y centroide
data/
  catalog/        <cultivo>/<problema>.json
  products/       <producto>.json
```

---

<div align="center">

<img src="brand/icon.512x512.png" width="72" alt="" />

**Mandrágora** · Herramienta de apoyo: confirmá siempre el diagnóstico y la aplicación<br/>con un ingeniero agrónomo y respetá el marbete del producto.

Licencia [MIT](LICENSE)

</div>
