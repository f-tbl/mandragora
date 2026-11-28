// Weather that favors each catalog entry (SPEC §2.1). Categories instead of degrees,
// so an entry can be compared with what the user reports in the form and with the
// zone's weather summary (SPEC §7). Cutoffs are on the mean temperature; frost
// (min ≤ 0 °C) and extreme heat (max ≥ 35 °C) stay separate marks in the summary.

export const TEMPERATURE_LEVELS = ["frio", "templado", "calido"] as const;
export type TemperatureLevel = (typeof TEMPERATURE_LEVELS)[number];

export const TEMPERATURE: Record<TemperatureLevel, { label: string }> = {
  frio: { label: "Frío (media menor a 15 °C)" },
  templado: { label: "Templado (media de 15 a 25 °C)" },
  calido: { label: "Cálido (media mayor a 25 °C)" },
};

export const HUMIDITY_LEVELS = ["alta", "baja"] as const;
export type HumidityLevel = (typeof HUMIDITY_LEVELS)[number];

export const HUMIDITY: Record<HumidityLevel, { label: string }> = {
  alta: {
    label: "Humedad alta (lluvias, rocío, mojado foliar o suelo saturado)",
  },
  baja: { label: "Humedad baja (sequía o suelo seco)" },
};
