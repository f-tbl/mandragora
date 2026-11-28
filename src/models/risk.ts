import { z } from "zod";
import { cropSchema } from "./catalog";
import type { fieldContextSchema } from "./field";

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
  /** The user's own fields within reach, with the cases near each one. */
  myFields: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      cases: z.number(),
      fields: z.number(),
    }),
  ),
});
export type RiskAlert = z.infer<typeof riskAlertSchema>;

export const riskOverviewSchema = z.object({
  alerts: z.array(riskAlertSchema),
  fields: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      crop: cropSchema.optional(),
      activeAlerts: z.number(),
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
