import { describe, expect, it } from "vitest";
import type { OpenMeteoHourly } from "@/models/weather";
import { summarizeWeather } from "./summary";

/** One day of 24 hours with a fixed temperature curve, humidity and rain. */
function day(
  date: string,
  {
    min,
    max,
    rh = 60,
    rainMm = 0,
  }: { min: number; max: number; rh?: number; rainMm?: number },
) {
  return Array.from({ length: 24 }, (_, h) => ({
    time: `${date}T${String(h).padStart(2, "0")}:00`,
    t: h === 5 ? min : h === 15 ? max : (min + max) / 2,
    rh,
    p: h === 0 ? rainMm : 0,
  }));
}

function hourly(...days: ReturnType<typeof day>[]): OpenMeteoHourly {
  const hours = days.flat();
  return {
    time: hours.map((x) => x.time),
    temperature_2m: hours.map((x) => x.t),
    relative_humidity_2m: hours.map((x) => x.rh),
    precipitation: hours.map((x) => x.p),
  };
}

describe("summarizeWeather", () => {
  it("counts frost, heat, rain days and humid hours", () => {
    const s = summarizeWeather(
      hourly(
        day("2026-11-20", { min: -1, max: 12 }),
        day("2026-11-21", { min: 18, max: 36, rainMm: 0.5 }),
        day("2026-11-22", { min: 10, max: 20, rh: 95, rainMm: 12 }),
      ),
    );
    expect(s?.from).toBe("2026-11-20");
    expect(s?.to).toBe("2026-11-22");
    expect(s?.period).toMatchObject({
      days: 3,
      tempMin: -1,
      tempMax: 36,
      frostDays: 1,
      heatDays: 1,
      rainDays: 1,
      rainMm: 12.5,
      humidHours: 24,
    });
  });

  it("separates the last days from the rest", () => {
    const days = Array.from({ length: 14 }, (_, i) =>
      day(`2026-11-${String(i + 1).padStart(2, "0")}`, {
        min: i < 11 ? 5 : 20,
        max: i < 11 ? 15 : 30,
      }),
    );
    const s = summarizeWeather(hourly(...days));
    expect(s?.recent.days).toBe(3);
    expect(s?.recent.tempMin).toBe(20);
    expect(s?.earlier?.days).toBe(11);
    expect(s?.earlier?.tempMax).toBe(15);
  });

  it("puts the period's mean temperature in a catalog category", () => {
    const cold = summarizeWeather(
      hourly(day("2026-07-01", { min: 2, max: 12 })),
    );
    const mild = summarizeWeather(
      hourly(day("2026-10-01", { min: 14, max: 26 })),
    );
    const hot = summarizeWeather(
      hourly(day("2026-01-10", { min: 24, max: 34 })),
    );
    expect([cold?.temperature, mild?.temperature, hot?.temperature]).toEqual([
      "frio",
      "templado",
      "calido",
    ]);
  });

  it("skips missing hours and returns null without data", () => {
    const h = hourly(day("2026-11-20", { min: 10, max: 20 }));
    h.temperature_2m[3] = null;
    expect(summarizeWeather(h)?.period.tempMin).toBe(10);
    expect(
      summarizeWeather({
        time: ["2026-11-20T00:00"],
        temperature_2m: [null],
        relative_humidity_2m: [null],
        precipitation: [null],
      }),
    ).toBeNull();
  });
});

describe("humidity category", () => {
  const days = (n: number, opts: Parameters<typeof day>[1]) =>
    Array.from({ length: n }, (_, i) =>
      day(`2026-11-${String(i + 1).padStart(2, "0")}`, opts),
    );

  it("is alta with many humid hours or frequent rain", () => {
    // 24 h/day at 95 %.
    expect(
      summarizeWeather(hourly(...days(14, { min: 10, max: 20, rh: 95 })))
        ?.humidity,
    ).toBe("alta");
    const rainy = days(14, { min: 10, max: 20 });
    for (const i of [0, 3, 6, 9])
      rainy[i] = day(rainy[i][0].time.slice(0, 10), {
        min: 10,
        max: 20,
        rainMm: 5,
      });
    expect(summarizeWeather(hourly(...rainy))?.humidity).toBe("alta");
  });

  it("is baja when it barely rains and the air is dry", () => {
    expect(
      summarizeWeather(hourly(...days(14, { min: 10, max: 30, rh: 40 })))
        ?.humidity,
    ).toBe("baja");
  });

  it("is null in between", () => {
    const mid = days(14, { min: 10, max: 20 });
    mid[0] = day("2026-11-01", { min: 10, max: 20, rainMm: 20 });
    expect(summarizeWeather(hourly(...mid))?.humidity).toBeNull();
  });
});
