import { ALERT_ACTIVE_DAYS } from "@/config/spread";
import { limitsEnv } from "@/lib/env";
import type { Session } from "@/models/auth";
import { fields } from "@/models/collections";
import {
  type NeighborProblems,
  type RiskAlert,
  type RiskOverview,
  type RiskPulse,
  riskOverviewSchema,
  riskPulseSchema,
} from "@/models/risk";
import { neighborProblems } from "./fields";

const DAY_MS = 24 * 60 * 60 * 1000;

type FieldNeighbors = {
  field: { id: string; name: string };
  neighbors: NeighborProblems;
};

/**
 * One alert per problem across all the user's fields (SPEC §6.3): each lists
 * which of the user's fields have cases within that problem's spread distance.
 * Active alerts first, newest first.
 */
export function mergeAlerts(
  perField: FieldNeighbors[],
  now: Date,
  activeDays = ALERT_ACTIVE_DAYS,
): RiskAlert[] {
  const cutoff = new Date(now.getTime() - activeDays * DAY_MS).toISOString();
  const byProblem = new Map<string, RiskAlert>();
  for (const { field, neighbors } of perField) {
    for (const n of neighbors) {
      const alert = byProblem.get(n.catalogId) ?? {
        catalogId: n.catalogId,
        name: n.name,
        type: n.type,
        crops: [],
        radiusKm: n.radiusKm,
        lastDate: n.lastDate,
        active: false,
        myFields: [],
      };
      for (const c of n.crops)
        if (!alert.crops.includes(c)) alert.crops.push(c);
      if (n.lastDate > alert.lastDate) alert.lastDate = n.lastDate;
      alert.active = alert.lastDate >= cutoff;
      alert.myFields.push({ ...field, cases: n.cases, fields: n.fields });
      byProblem.set(n.catalogId, alert);
    }
  }
  return [...byProblem.values()]
    .map((a) => ({
      ...a,
      myFields: a.myFields.sort((x, y) => y.cases - x.cases),
    }))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.lastDate.localeCompare(a.lastDate),
    );
}

async function ownFieldDocs(session: Session) {
  return (await fields())
    .find({ role: session.role })
    .sort({ name: 1 })
    .toArray();
}

async function perFieldNeighbors(
  docs: Awaited<ReturnType<typeof ownFieldDocs>>,
  now: Date,
) {
  return Promise.all(
    docs.map(async (doc) => ({
      field: { id: doc._id.toHexString(), name: doc.name },
      neighbors: (await neighborProblems(doc, now)).neighbors,
    })),
  );
}

/** Everything /riesgo shows: neighbor alerts across the user's fields. */
export async function getRiskOverview(
  session: Session,
  now = new Date(),
): Promise<RiskOverview> {
  const docs = await ownFieldDocs(session);

  const perField = await perFieldNeighbors(docs, now);
  const alerts = mergeAlerts(perField, now);
  const activeByField = new Map<string, number>();
  for (const a of alerts)
    if (a.active)
      for (const f of a.myFields)
        activeByField.set(f.id, (activeByField.get(f.id) ?? 0) + 1);

  return riskOverviewSchema.parse({
    alerts,
    fields: docs.map((d) => ({
      id: d._id.toHexString(),
      name: d.name,
      crop: d.crop,
      activeAlerts: activeByField.get(d._id.toHexString()) ?? 0,
    })),
    neighborDays: limitsEnv().FIELD_NEIGHBOR_DAYS,
    activeDays: ALERT_ACTIVE_DAYS,
  });
}

/** The menu badge: the dates of the active alerts, so the client can tell which are new. */
export async function getRiskPulse(
  session: Session,
  now = new Date(),
): Promise<RiskPulse> {
  const alerts = mergeAlerts(
    await perFieldNeighbors(await ownFieldDocs(session), now),
    now,
  );
  return riskPulseSchema.parse({
    activeAlertDates: alerts.filter((a) => a.active).map((a) => a.lastDate),
  });
}
