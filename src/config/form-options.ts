import type { Crop } from "./crops";

// Values are stored in Mongo and sent to Claude; labels are what the user sees.
// Catalog entries must use these same values (see the catalog-entry skill).
export type Option = { value: string; label: string };

export const ORGANS: Option[] = [
  { value: "hoja-haz", label: "Hoja (haz)" },
  { value: "hoja-enves", label: "Hoja (envés)" },
  { value: "tallo", label: "Tallo" },
  { value: "raiz", label: "Raíz" },
  { value: "fruto", label: "Espiga / mazorca / vaina / racimo" },
  { value: "planta-entera", label: "Planta entera" },
];

export const COLORS: Option[] = [
  { value: "amarillo", label: "Amarillo" },
  { value: "verde-palido", label: "Verde pálido" },
  { value: "castaño", label: "Castaño" },
  { value: "marron-rojizo", label: "Marrón rojizo" },
  { value: "negro", label: "Negro" },
  { value: "gris", label: "Gris" },
  { value: "blanco", label: "Blanco" },
  { value: "naranja", label: "Naranja" },
  { value: "purpura", label: "Púrpura" },
];

export const SYMPTOM_TYPES: Option[] = [
  { value: "manchas", label: "Manchas" },
  { value: "pustulas", label: "Pústulas" },
  { value: "amarillamiento", label: "Amarillamiento" },
  { value: "marchitez", label: "Marchitez" },
  { value: "necrosis", label: "Necrosis" },
  { value: "deformacion", label: "Deformación" },
  { value: "polvillo", label: "Polvillo" },
  { value: "insectos", label: "Presencia de insectos" },
];

export const DISTRIBUTIONS: Option[] = [
  { value: "aisladas", label: "Plantas aisladas" },
  { value: "manchones", label: "Manchones" },
  { value: "generalizada", label: "Generalizada" },
  { value: "bordes", label: "Bordes del lote" },
];

export const WEATHER: Option[] = [
  { value: "lluvias", label: "Lluvias" },
  { value: "humedad-alta", label: "Humedad alta" },
  { value: "heladas", label: "Heladas" },
  { value: "calor", label: "Calor" },
  { value: "sequia", label: "Sequía" },
];

export const PHENOLOGY: Record<Crop, Option[]> = {
  soja: [
    { value: "VE-V3", label: "Emergencia a V3" },
    { value: "V4-Vn", label: "Vegetativo avanzado (V4 en adelante)" },
    { value: "R1-R2", label: "Floración (R1-R2)" },
    { value: "R3-R4", label: "Formación de vainas (R3-R4)" },
    { value: "R5-R6", label: "Llenado de granos (R5-R6)" },
    { value: "R7-R8", label: "Madurez (R7-R8)" },
  ],
  maiz: [
    { value: "VE-V5", label: "Emergencia a V5" },
    { value: "V6-VT", label: "Vegetativo avanzado (V6 a panoja)" },
    { value: "R1-R2", label: "Floración y cuaje (R1-R2)" },
    { value: "R3-R5", label: "Llenado de granos (R3-R5)" },
    { value: "R6", label: "Madurez fisiológica (R6)" },
  ],
  trigo: [
    { value: "Z10-Z29", label: "Plántula y macollaje" },
    { value: "Z30-Z39", label: "Encañazón" },
    { value: "Z40-Z59", label: "Vaina engrosada y espigazón" },
    { value: "Z60-Z69", label: "Floración" },
    { value: "Z70-Z89", label: "Llenado de granos" },
    { value: "Z90-Z99", label: "Madurez" },
  ],
  vid: [
    { value: "brotacion", label: "Brotación" },
    { value: "floracion", label: "Floración" },
    { value: "cuaje", label: "Cuaje" },
    { value: "envero", label: "Envero" },
    { value: "maduracion", label: "Maduración" },
    { value: "poscosecha", label: "Poscosecha" },
  ],
};

// Form fields Claude can ask for in a question round (SPEC §3.4); keys of DiagnosisForm.
export const FORM_FIELDS = [
  "organs",
  "colors",
  "symptomTypes",
  "distribution",
  "phenology",
  "weather",
] as const;
export type FormField = (typeof FORM_FIELDS)[number];

export const FIELD_LABELS: Record<FormField, string> = {
  organs: "Órgano afectado",
  colors: "Color de la lesión",
  symptomTypes: "Tipo de síntoma",
  distribution: "Distribución en el lote",
  phenology: "Estado fenológico",
  weather: "Clima reciente",
};

export const SINGLE_CHOICE: FormField[] = ["distribution", "phenology"];

export const fieldOptions = (crop: Crop, field: FormField): Option[] =>
  ({
    organs: ORGANS,
    colors: COLORS,
    symptomTypes: SYMPTOM_TYPES,
    distribution: DISTRIBUTIONS,
    phenology: PHENOLOGY[crop],
    weather: WEATHER,
  })[field];

export const values = (options: Option[]) => options.map((o) => o.value);

export const labelFor = (options: Option[], value: string) =>
  options.find((o) => o.value === value)?.label ?? value;
