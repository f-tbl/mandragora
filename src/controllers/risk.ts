import { ObjectId } from "mongodb";
import type { HumidityLevel, TemperatureLevel } from "@/config/climate";
import type { Crop } from "@/config/crops";
import { ALERT_ACTIVE_DAYS, SPREAD, type SpreadLevel } from "@/config/spread";
import { limitsEnv } from "@/lib/env";
import { zoneWeather } from "@/lib/weather/zone-weather";
import type { Session } from "@/models/auth";
import { catalogEntries, fields } from "@/models/collections";
import {
  type NeighborProblems,
  type RiskAlert,
  type RiskFavored,
  type RiskOverview,
  type RiskPulse,
  riskOverviewSchema,
  riskPulseSchema,
} from "@/models/risk";
import type { WeatherSummary } from "@/models/weather";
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
        temperature: [],
        humidity: [],
        myFields: [],
      };
      for (const c of n.crops)
        if (!alert.crops.includes(c)) alert.crops.push(c);
      if (n.lastDate > alert.lastDate) alert.lastDate = n.lastDate;
      alert.active = alert.lastDate >= cutoff;
      alert.myFields.push({
        ...field,
        cases: n.cases,
        fields: n.fields,
        weatherFavors: false,
      });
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

type Climate = { temperature: TemperatureLevel[]; humidity: HumidityLevel[] };

/**
 * Whether a zone's weather is one the problem favors (SPEC §6.3): every
 * dimension the catalog gives has to match, and it has to give at least one.
 * A period with in-between humidity matches no entry that asks for humidity.
 */
export function climateFavors(
  entry: Climate,
  weather: Pick<WeatherSummary, "temperature" | "humidity"> | null | undefined,
) {
  if (!weather) return false;
  const { temperature, humidity } = entry;
  if (!temperature.length && !humidity.length) return false;
  if (temperature.length && !temperature.includes(weather.temperature))
    return false;
  if (
    humidity.length &&
    !(weather.humidity && humidity.includes(weather.humidity))
  )
    return false;
  return true;
}

/**
 * Crosses each alert with the zone weather of the user's fields (SPEC §6.3).
 * A field planted with a crop the problem doesn't affect is never marked.
 */
export function applyWeather(
  alerts: RiskAlert[],
  climateByProblem: Map<string, Climate>,
  weatherByField: Map<string, WeatherSummary | null>,
  cropByField: Map<string, Crop | undefined> = new Map(),
): RiskAlert[] {
  return alerts.map((a) => {
    const climate = climateByProblem.get(a.catalogId) ?? {
      temperature: [],
      humidity: [],
    };
    return {
      ...a,
      ...climate,
      myFields: a.myFields.map((f) => {
        const crop = cropByField.get(f.id);
        return {
          ...f,
          weatherFavors:
            (!crop || a.crops.includes(crop)) &&
            climateFavors(climate, weatherByField.get(f.id)),
        };
      }),
    };
  });
}

type FavoredCandidate = Climate & {
  _id: ObjectId;
  name: string;
  type: string;
  crops: Crop[];
  spread: SpreadLevel;
};

/**
 * The diseases and pests of the field's crop that its zone weather favors
 * (SPEC §6.3). Those with cases nearby go first, then the ones whose catalog
 * gives both temperature and humidity, then the ones that travel farther.
 */
export function favoredProblems(
  entries: FavoredCandidate[],
  crop: Crop | undefined,
  weather: WeatherSummary | null,
  nearby: Set<string>,
): RiskFavored[] {
  if (!crop || !weather) return [];
  return entries
    .filter((e) => e.crops.includes(crop) && climateFavors(e, weather))
    .map((e) => ({
      catalogId: e._id.toHexString(),
      name: e.name,
      type: e.type,
      spread: e.spread,
      nearby: nearby.has(e._id.toHexString()),
      both: e.temperature.length > 0 && e.humidity.length > 0,
    }))
    .sort(
      (a, b) =>
        Number(b.nearby) - Number(a.nearby) ||
        Number(b.both) - Number(a.both) ||
        SPREAD[b.spread].km - SPREAD[a.spread].km ||
        a.name.localeCompare(b.name, "es"),
    )
    .map(({ both: _, ...rest }) => rest);
}

async function problemClimates(ids: string[]) {
  const valid = ids.filter((id) => ObjectId.isValid(id));
  if (!valid.length) return new Map<string, Climate>();
  const docs = await (await catalogEntries())
    .find(
      { _id: { $in: valid.map((id) => new ObjectId(id)) } },
      { projection: { temperature: 1, humidity: 1 } },
    )
    .toArray();
  return new Map(
    docs.map(
      (d) =>
        [
          d._id.toHexString(),
          { temperature: d.temperature ?? [], humidity: d.humidity ?? [] },
        ] as const,
    ),
  );
}

/** Reviewed diseases and pests of these crops that have weather data (§2). */
async function climateCandidates(crops: Crop[]): Promise<FavoredCandidate[]> {
  if (!crops.length) return [];
  const docs = await (await catalogEntries())
    .find(
      {
        reviewed: true,
        type: { $in: ["enfermedad", "plaga"] },
        crops: { $in: crops },
        $or: [
          { "temperature.0": { $exists: true } },
          { "humidity.0": { $exists: true } },
        ],
      },
      {
        projection: {
          name: 1,
          type: 1,
          crops: 1,
          spread: 1,
          temperature: 1,
          humidity: 1,
        },
      },
    )
    .toArray();
  return docs.map((d) => ({
    _id: d._id,
    name: d.name,
    type: d.type,
    crops: d.crops,
    spread: d.spread,
    temperature: d.temperature ?? [],
    humidity: d.humidity ?? [],
  }));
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

/** Everything /riesgo shows: neighbor alerts and zone weather across the user's fields. */
export async function getRiskOverview(
  session: Session,
  now = new Date(),
): Promise<RiskOverview> {
  const docs = await ownFieldDocs(session);

  const [perField, weathers] = await Promise.all([
    perFieldNeighbors(docs, now),
    Promise.all(docs.map((d) => zoneWeather(d.centroid.coordinates, now))),
  ]);
  const weatherByField = new Map(
    docs.map((d, i) => [d._id.toHexString(), weathers[i]] as const),
  );
  const merged = mergeAlerts(perField, now);
  const crops = [...new Set(docs.flatMap((d) => (d.crop ? [d.crop] : [])))];
  const [climates, candidates] = await Promise.all([
    problemClimates(merged.map((a) => a.catalogId)),
    climateCandidates(crops),
  ]);
  const alerts = applyWeather(
    merged,
    climates,
    weatherByField,
    new Map(docs.map((d) => [d._id.toHexString(), d.crop] as const)),
  );
  const nearbyByField = new Map<string, Set<string>>();
  for (const a of alerts)
    for (const f of a.myFields)
      nearbyByField.set(
        f.id,
        (nearbyByField.get(f.id) ?? new Set()).add(a.catalogId),
      );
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
      weather: weatherByField.get(d._id.toHexString()) ?? null,
      favored: favoredProblems(
        candidates,
        d.crop,
        weatherByField.get(d._id.toHexString()) ?? null,
        nearbyByField.get(d._id.toHexString()) ?? new Set(),
      ),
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
