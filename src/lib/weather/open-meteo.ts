import { cacheLife } from "next/cache";
import { WEATHER_PAST_DAYS, WEATHER_TIMEOUT_MS } from "@/config/climate";
import type { LngLat } from "@/lib/geo/polygon";
import { openMeteoHourlySchema, type WeatherSummary } from "@/models/weather";
import { summarizeWeather } from "./summary";

/** 2 decimals (~1 km): the only precision that leaves the server (SPEC §7). */
export const roundCoord = (n: number) => Math.round(n * 100) / 100;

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

// Cached per rounded point: neighbors and reloads reuse it, and it keeps us
// inside Open-Meteo's free rate limits. Failures throw, so they aren't cached.
async function fetchSummary(lat: number, lon: number) {
  "use cache";
  cacheLife("hours");
  const res = await fetch(openMeteoUrl(lat, lon), {
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const summary = summarizeWeather(
    openMeteoHourlySchema.parse(await res.json()).hourly,
  );
  if (!summary) throw new Error("Open-Meteo sin datos");
  return summary;
}

/** Weather of the last WEATHER_PAST_DAYS days at a point; null if it fails. */
export async function zoneWeather([
  lng,
  lat,
]: LngLat): Promise<WeatherSummary | null> {
  try {
    return await fetchSummary(roundCoord(lat), roundCoord(lng));
  } catch (err) {
    console.warn("zoneWeather:", err instanceof Error ? err.message : err);
    return null;
  }
}
