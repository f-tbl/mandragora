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

/** Mean temperature to category, with the cutoffs above. */
export function temperatureLevel(meanC: number): TemperatureLevel {
  if (meanC < 15) return "frio";
  if (meanC <= 25) return "templado";
  return "calido";
}

// Zone weather (SPEC §7).
export const WEATHER_PAST_DAYS = 14;
/** The last days are summarized apart: what favors a problem showing up now. */
export const WEATHER_RECENT_DAYS = 3;
export const WEATHER_TIMEOUT_MS = 5000;
export const FROST_MAX_C = 0;
export const HEAT_MIN_C = 35;
export const RAIN_DAY_MM = 1;
/** Hours at or above this relative humidity approximate leaf wetness. */
export const HUMID_HOUR_RH = 90;

// Humidity category of the zone weather (SPEC §7), comparable with the catalog's
// `humidity` (§2). Per-day rates, so a shorter period (NASA POWER's lag) compares
// the same. Provisional cutoffs for the agronomist to review (SPEC §14).
/** `alta`: ≥ 3 h/day with RH ≥ 90 % (42 h in 14 days)... */
export const HUMID_HOURS_PER_DAY_ALTA = 3;
/** ...or rain on ≥ 1 of every 4 days (4 of 14). */
export const RAIN_DAYS_SHARE_ALTA = 0.25;
/** `baja`: < 0.5 mm/day of rain (7 mm in 14 days) and < 1 h/day with RH ≥ 90 %. */
export const RAIN_MM_PER_DAY_BAJA = 0.5;
export const HUMID_HOURS_PER_DAY_BAJA = 1;

export function humidityLevel(s: {
  days: number;
  humidHours: number;
  rainDays: number;
  rainMm: number;
}): HumidityLevel | null {
  if (!s.days) return null;
  const humidPerDay = s.humidHours / s.days;
  if (
    humidPerDay >= HUMID_HOURS_PER_DAY_ALTA ||
    s.rainDays / s.days >= RAIN_DAYS_SHARE_ALTA
  )
    return "alta";
  if (
    s.rainMm / s.days < RAIN_MM_PER_DAY_BAJA &&
    humidPerDay < HUMID_HOURS_PER_DAY_BAJA
  )
    return "baja";
  return null;
}
