import { cacheLife } from "next/cache";
import { WEATHER_PAST_DAYS, WEATHER_TIMEOUT_MS } from "@/config/climate";
import type { LngLat } from "@/lib/geo/polygon";
import {
  nasaPowerHourlySchema,
  openMeteoHourlySchema,
  type WeatherSummary,
} from "@/models/weather";
import { nasaPowerUrl, powerToHourly, powerWindow } from "./nasa-power";
import { roundCoord } from "./round";
import { summarizeWeather } from "./summary";

export { roundCoord };

export function openMeteoUrl(lat: number, lon: number) {
  const q = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    hourly: "temperature_2m,relative_humidity_2m,precipitation",
    past_days: String(WEATHER_PAST_DAYS),
    forecast_days: "0",
    timezone: "America/Argentina/Buenos_Aires",
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

async function getJson(url: string) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

// Cached per rounded point: neighbors and reloads reuse it, and it keeps us
// inside the free rate limits. Failures throw, so they aren't cached.
async function fromOpenMeteo(lat: number, lon: number) {
  "use cache";
  cacheLife("hours");
  const hourly = openMeteoHourlySchema.parse(
    await getJson(openMeteoUrl(lat, lon)),
  ).hourly;
  const summary = summarizeWeather(hourly, "open-meteo");
  if (!summary) throw new Error("Open-Meteo sin datos");
  return summary;
}

async function fromNasaPower(
  lat: number,
  lon: number,
  window: { start: string; end: string },
) {
  "use cache";
  cacheLife("hours");
  const json = nasaPowerHourlySchema.parse(
    await getJson(nasaPowerUrl(lat, lon, window)),
  );
  const summary = summarizeWeather(powerToHourly(json), "nasa-power");
  if (!summary) throw new Error("NASA POWER sin datos");
  return summary;
}

const reason = (err: unknown) => (err instanceof Error ? err.message : err);

/**
 * Weather of the last WEATHER_PAST_DAYS days at a point (SPEC §7): Open-Meteo,
 * and NASA POWER when it fails (rate limit, timeout). Null if both fail.
 */
export async function zoneWeather(
  [lng, lat]: LngLat,
  now = new Date(),
): Promise<WeatherSummary | null> {
  const rLat = roundCoord(lat);
  const rLon = roundCoord(lng);
  try {
    return await fromOpenMeteo(rLat, rLon);
  } catch (err) {
    console.warn("zoneWeather: Open-Meteo:", reason(err));
  }
  try {
    return await fromNasaPower(rLat, rLon, powerWindow(now));
  } catch (err) {
    console.warn("zoneWeather: NASA POWER:", reason(err));
    return null;
  }
}
