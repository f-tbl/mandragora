import { describe, expect, it } from "vitest";
import { nasaPowerUrl, powerToHourly, powerWindow } from "./nasa-power";
import { summarizeWeather } from "./summary";

describe("NASA POWER fallback", () => {
  it("asks for the 14 days before today in Argentina, with rounded coordinates", () => {
    // 01:30 in Argentina on Nov 28 is still Nov 28 there (UTC is 04:30).
    const w = powerWindow(new Date("2026-11-28T04:30:00Z"));
    expect(w).toEqual({ start: "20261114", end: "20261127" });
    const url = new URL(nasaPowerUrl(-33.123456, -61.987654, w));
    expect(url.searchParams.get("latitude")).toBe("-33.12");
    expect(url.searchParams.get("longitude")).toBe("-61.99");
    expect(url.searchParams.get("parameters")).toBe("T2M,RH2M,PRECTOTCORR");
  });

  it("turns -999 into missing values and drops the days it hasn't published yet", () => {
    const hourly = powerToHourly({
      properties: {
        parameter: {
          T2M: { "2026112600": 10, "2026112613": 20, "2026112700": -999 },
          RH2M: { "2026112600": 95, "2026112613": 60, "2026112700": -999 },
          PRECTOTCORR: {
            "2026112600": 2,
            "2026112613": -999,
            "2026112700": -999,
          },
        },
      },
    });
    expect(hourly.time).toEqual([
      "2026-11-26T00:00",
      "2026-11-26T13:00",
      "2026-11-27T00:00",
    ]);
    expect(hourly.precipitation).toEqual([2, null, null]);
    const s = summarizeWeather(hourly, "nasa-power");
    expect(s).toMatchObject({
      source: "nasa-power",
      from: "2026-11-26",
      to: "2026-11-26",
      period: { tempMin: 10, tempMax: 20, rainMm: 2, humidHours: 1 },
    });
  });
});
