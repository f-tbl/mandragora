import { z } from "zod";
import { HUMIDITY_LEVELS, TEMPERATURE_LEVELS } from "@/config/climate";
import { SPREAD_LEVELS } from "@/config/spread";
import { cropSchema } from "./catalog";
import type { fieldContextSchema } from "./field";
import { weatherSummarySchema } from "./weather";

// What reaches the client on /riesgo. Like the field profile, it names problems
// and counts: never coordinates, nor the name or id of a neighboring field.

export const riskAlertSchema = z.object({
  catalogId: z.string(),
  name: z.string(),
  type: z.string(),
  crops: z.array(cropSchema),
  radiusKm: z.number(),
  lastDate: z.string(),
  /** Diagnosed within ALERT_ACTIVE_DAYS: what the user should watch for now. */
  active: z.boolean(),
  /** Temperature that favors the problem, from the catalog (§2). */
  temperature: z.array(z.enum(TEMPERATURE_LEVELS)),
  humidity: z.array(z.enum(HUMIDITY_LEVELS)),
  /** The user's own fields within reach, with the cases near each one. */
  myFields: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      cases: z.number(),
      fields: z.number(),
      /** The field's zone temperature (§7) is one the problem favors. */
      weatherFavors: z.boolean(),
    }),
  ),
});
export type RiskAlert = z.infer<typeof riskAlertSchema>;

/** A disease or pest of the field's crop that its zone weather favors (§6.3). */
export const riskFavoredSchema = z.object({
  catalogId: z.string(),
  name: z.string(),
  type: z.string(),
  spread: z.enum(SPREAD_LEVELS),
  /** It also has cases in neighboring fields. */
  nearby: z.boolean(),
});
export type RiskFavored = z.infer<typeof riskFavoredSchema>;

export const riskOverviewSchema = z.object({
  alerts: z.array(riskAlertSchema),
  fields: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      crop: cropSchema.optional(),
      activeAlerts: z.number(),
      /** Zone weather at the field's centroid; null if it couldn't be fetched. */
      weather: weatherSummarySchema.nullable(),
      favored: z.array(riskFavoredSchema),
    }),
  ),
  neighborDays: z.number(),
  activeDays: z.number(),
});
export type RiskOverview = z.infer<typeof riskOverviewSchema>;

/** For the menu badge: only dates, to tell which alerts are new. */
export const riskPulseSchema = z.object({
  activeAlertDates: z.array(z.string()),
});
export type RiskPulse = z.infer<typeof riskPulseSchema>;

export type NeighborProblems = z.infer<typeof fieldContextSchema>["neighbors"];
