import { z } from "zod";
import { TEMPERATURE_LEVELS } from "@/config/climate";

// The zone weather summary (SPEC §7). Computed on the server from the rounded
// point; it never carries coordinates.

export const weatherStatsSchema = z.object({
  days: z.number(),
  tempMin: z.number(),
  tempMean: z.number(),
  tempMax: z.number(),
  frostDays: z.number(),
  heatDays: z.number(),
  rainMm: z.number(),
  rainDays: z.number(),
  humidityMean: z.number(),
  humidHours: z.number(),
});
export type WeatherStats = z.infer<typeof weatherStatsSchema>;

export const weatherSummarySchema = z.object({
  /** First and last day, YYYY-MM-DD in Argentina time. */
  from: z.string(),
  to: z.string(),
  /** The whole period. */
  period: weatherStatsSchema,
  /** The last WEATHER_RECENT_DAYS days, apart from the rest. */
  recent: weatherStatsSchema,
  earlier: weatherStatsSchema.nullable(),
  /** Category of the period's mean temperature, to compare with the catalog (§2). */
  temperature: z.enum(TEMPERATURE_LEVELS),
});
export type WeatherSummary = z.infer<typeof weatherSummarySchema>;

/** Open-Meteo's hourly block (only what we request). */
export const openMeteoHourlySchema = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: z.array(z.number().nullable()),
    relative_humidity_2m: z.array(z.number().nullable()),
    precipitation: z.array(z.number().nullable()),
  }),
});
export type OpenMeteoHourly = z.infer<typeof openMeteoHourlySchema>["hourly"];
