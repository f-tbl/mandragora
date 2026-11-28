import { describe, expect, it, vi } from "vitest";
import { riskAlertSchema } from "@/models/risk";
import type { WeatherSummary } from "@/models/weather";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const { applyWeather, mergeAlerts } = await import("./risk");

const now = new Date("2026-11-28T12:00:00Z");

const problem = (
  catalogId: string,
  name: string,
  lastDate: string,
  cases: number,
  fields: number,
) => ({
  catalogId,
  name,
  type: "plaga",
  crops: ["maiz" as const],
  cases,
  fields,
  lastDate,
  radiusKm: 30,
});

describe("mergeAlerts", () => {
  const lote4 = { id: "a".repeat(24), name: "Lote 4" };
  const bajo = { id: "b".repeat(24), name: "El Bajo" };
  const alerts = mergeAlerts(
    [
      {
        field: lote4,
        neighbors: [
          problem(
            "chicharrita",
            "Chicharrita",
            "2026-11-20T00:00:00.000Z",
            2,
            1,
          ),
          problem("roya", "Roya", "2026-05-01T00:00:00.000Z", 1, 1),
        ],
      },
      {
        field: bajo,
        neighbors: [
          problem(
            "chicharrita",
            "Chicharrita",
            "2026-11-25T00:00:00.000Z",
            3,
            2,
          ),
        ],
      },
    ],
    now,
    30,
  );

  it("groups a problem across the user's fields, most cases first", () => {
    expect(alerts[0]).toMatchObject({
      catalogId: "chicharrita",
      active: true,
      lastDate: "2026-11-25T00:00:00.000Z",
      myFields: [
        { id: bajo.id, name: "El Bajo", cases: 3, fields: 2 },
        { id: lote4.id, name: "Lote 4", cases: 2, fields: 1 },
      ],
    });
  });

  it("marks old cases as not active and lists them after the active ones", () => {
    expect(alerts.map((a) => [a.catalogId, a.active])).toEqual([
      ["chicharrita", true],
      ["roya", false],
    ]);
  });

  it("only carries the user's own fields, never a neighbor's id, name or position", () => {
    for (const a of alerts) {
      expect(riskAlertSchema.parse(a)).toEqual(a);
      expect(Object.keys(a).sort()).toEqual(
        [
          "active",
          "catalogId",
          "crops",
          "lastDate",
          "myFields",
          "name",
          "radiusKm",
          "temperature",
          "type",
        ].sort(),
      );
      for (const f of a.myFields) expect([lote4.id, bajo.id]).toContain(f.id);
    }
  });
});

describe("applyWeather", () => {
  const field = (id: string) => ({
    id,
    name: id,
    cases: 1,
    fields: 1,
    weatherFavors: false,
  });
  const alert = {
    catalogId: "roya",
    name: "Roya",
    type: "enfermedad",
    crops: ["trigo" as const],
    radiusKm: 30,
    lastDate: "2026-11-25T00:00:00.000Z",
    active: true,
    temperature: [],
    myFields: [field("templado"), field("calido"), field("sin-clima")],
  };
  const weather = (temperature: WeatherSummary["temperature"]) =>
    ({ temperature }) as WeatherSummary;

  it("marks the fields whose zone temperature the problem favors", () => {
    const [a] = applyWeather(
      [alert],
      new Map([["roya", ["templado" as const]]]),
      new Map([
        ["templado", weather("templado")],
        ["calido", weather("calido")],
        ["sin-clima", null],
      ]),
    );
    expect(a.temperature).toEqual(["templado"]);
    expect(a.myFields.map((f) => [f.id, f.weatherFavors])).toEqual([
      ["templado", true],
      ["calido", false],
      ["sin-clima", false],
    ]);
  });

  it("never marks a problem without weather data in the catalog", () => {
    const [a] = applyWeather(
      [alert],
      new Map(),
      new Map([["templado", weather("templado")]]),
    );
    expect(a.myFields.every((f) => !f.weatherFavors)).toBe(true);
  });
});
