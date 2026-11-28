import { WEATHER_PAST_DAYS } from "@/config/climate";
import type { NasaPowerHourly, OpenMeteoHourly } from "@/models/weather";
import { roundCoord } from "./round";

const MISSING = -999;
const DAY_MS = 24 * 60 * 60 * 1000;

const ymd = (d: Date) =>
  d
    .toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })
    .replaceAll("-", "");

/** The same window as Open-Meteo: the WEATHER_PAST_DAYS days before today, in Argentina. */
export function powerWindow(now: Date) {
  return {
    start: ymd(new Date(now.getTime() - WEATHER_PAST_DAYS * DAY_MS)),
    end: ymd(new Date(now.getTime() - DAY_MS)),
  };
}

export function nasaPowerUrl(
  lat: number,
  lon: number,
  { start, end }: { start: string; end: string },
) {
  const q = new URLSearchParams({
    parameters: "T2M,RH2M,PRECTOTCORR",
    community: "AG",
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    start,
    end,
    format: "JSON",
    // Local solar time: close enough to Argentina time to split days.
    "time-standard": "LST",
  });
  return `https://power.larc.nasa.gov/api/temporal/hourly/point?${q}`;
}

/** NASA POWER's hourly data in Open-Meteo's shape, missing values as null. */
export function powerToHourly(json: NasaPowerHourly): OpenMeteoHourly {
  const { T2M, RH2M, PRECTOTCORR } = json.properties.parameter;
  const keys = Object.keys(T2M).sort();
  const val = (rec: Record<string, number>, k: string) => {
    const v = rec[k];
    return v == null || v === MISSING ? null : v;
  };
  return {
    // "2026112613" → "2026-11-26T13:00"
    time: keys.map(
      (k) =>
        `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}T${k.slice(8, 10)}:00`,
    ),
    temperature_2m: keys.map((k) => val(T2M, k)),
    relative_humidity_2m: keys.map((k) => val(RH2M, k)),
    precipitation: keys.map((k) => val(PRECTOTCORR, k)),
  };
}
