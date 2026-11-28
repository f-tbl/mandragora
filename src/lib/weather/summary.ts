import {
  FROST_MAX_C,
  HEAT_MIN_C,
  HUMID_HOUR_RH,
  humidityLevel,
  RAIN_DAY_MM,
  temperatureLevel,
  WEATHER_RECENT_DAYS,
} from "@/config/climate";
import type {
  OpenMeteoHourly,
  WeatherStats,
  WeatherSummary,
} from "@/models/weather";

type Day = {
  date: string;
  temps: number[];
  rh: number[];
  rainMm: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function groupByDay(h: OpenMeteoHourly): Day[] {
  const days = new Map<string, Day>();
  h.time.forEach((time, i) => {
    // Times come in local Argentina time ("2026-11-28T13:00").
    const date = time.slice(0, 10);
    const day = days.get(date) ?? { date, temps: [], rh: [], rainMm: 0 };
    const t = h.temperature_2m[i];
    const rh = h.relative_humidity_2m[i];
    const p = h.precipitation[i];
    if (t != null) day.temps.push(t);
    if (rh != null) day.rh.push(rh);
    if (p != null) day.rainMm += p;
    days.set(date, day);
  });
  return [...days.values()]
    .filter((d) => d.temps.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function stats(days: Day[]): WeatherStats {
  const temps = days.flatMap((d) => d.temps);
  const rh = days.flatMap((d) => d.rh);
  return {
    days: days.length,
    tempMin: round1(Math.min(...temps)),
    tempMean: round1(mean(temps)),
    tempMax: round1(Math.max(...temps)),
    frostDays: days.filter((d) => Math.min(...d.temps) <= FROST_MAX_C).length,
    heatDays: days.filter((d) => Math.max(...d.temps) >= HEAT_MIN_C).length,
    rainMm: round1(days.reduce((a, d) => a + d.rainMm, 0)),
    rainDays: days.filter((d) => d.rainMm >= RAIN_DAY_MM).length,
    humidityMean: rh.length ? Math.round(mean(rh)) : 0,
    humidHours: rh.filter((v) => v >= HUMID_HOUR_RH).length,
  };
}

/** Zone weather summary from Open-Meteo's hourly data (SPEC §7); null without data. */
export function summarizeWeather(
  hourly: OpenMeteoHourly,
  source: WeatherSummary["source"] = "open-meteo",
  recentDays = WEATHER_RECENT_DAYS,
): WeatherSummary | null {
  const days = groupByDay(hourly);
  if (!days.length) return null;
  const period = stats(days);
  const cut = Math.max(0, days.length - recentDays);
  return {
    source,
    from: days[0].date,
    to: days[days.length - 1].date,
    period,
    recent: stats(days.slice(cut)),
    earlier: cut > 0 ? stats(days.slice(0, cut)) : null,
    temperature: temperatureLevel(period.tempMean),
    humidity: humidityLevel(period),
  };
}
