import { ObjectId } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { riskAlertSchema } from "@/models/risk";
import type { WeatherSummary } from "@/models/weather";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const { applyWeather, climateFavors, favoredProblems, mergeAlerts } =
  await import("./risk");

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
          "humidity",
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

describe("climateFavors", () => {
  const w = (
    temperature: WeatherSummary["temperature"],
    humidity: WeatherSummary["humidity"],
  ) => ({ temperature, humidity });

  it("needs every dimension the catalog gives to match", () => {
    const roya = {
      temperature: ["templado" as const],
      humidity: ["alta" as const],
    };
    expect(climateFavors(roya, w("templado", "alta"))).toBe(true);
    expect(climateFavors(roya, w("templado", "baja"))).toBe(false);
    expect(climateFavors(roya, w("calido", "alta"))).toBe(false);
    // In-between humidity doesn't count as alta.
    expect(climateFavors(roya, w("templado", null))).toBe(false);
  });

  it("matches on the only dimension given, and never without data", () => {
    expect(
      climateFavors(
        { temperature: [], humidity: ["baja"] },
        w("calido", "baja"),
      ),
    ).toBe(true);
    expect(
      climateFavors({ temperature: ["frio"], humidity: [] }, w("frio", null)),
    ).toBe(true);
    expect(
      climateFavors({ temperature: [], humidity: [] }, w("frio", "alta")),
    ).toBe(false);
    expect(climateFavors({ temperature: ["frio"], humidity: [] }, null)).toBe(
      false,
    );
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
    humidity: [],
    myFields: [field("humedo"), field("seco"), field("sin-clima")],
  };
  const weather = (
    temperature: WeatherSummary["temperature"],
    humidity: WeatherSummary["humidity"],
  ) => ({ temperature, humidity }) as WeatherSummary;

  it("marks the fields whose zone weather the problem favors", () => {
    const [a] = applyWeather(
      [alert],
      new Map([
        [
          "roya",
          { temperature: ["templado" as const], humidity: ["alta" as const] },
        ],
      ]),
      new Map([
        ["humedo", weather("templado", "alta")],
        ["seco", weather("templado", "baja")],
        ["sin-clima", null],
      ]),
    );
    expect(a).toMatchObject({ temperature: ["templado"], humidity: ["alta"] });
    expect(a.myFields.map((f) => [f.id, f.weatherFavors])).toEqual([
      ["humedo", true],
      ["seco", false],
      ["sin-clima", false],
    ]);
  });

  it("doesn't mark a field planted with a crop the problem doesn't affect", () => {
    const [a] = applyWeather(
      [alert],
      new Map([
        [
          "roya",
          { temperature: ["templado" as const], humidity: ["alta" as const] },
        ],
      ]),
      new Map([["humedo", weather("templado", "alta")]]),
      new Map([["humedo", "soja" as const]]),
    );
    expect(a.myFields[0].weatherFavors).toBe(false);
  });

  it("never marks a problem without weather data in the catalog", () => {
    const [a] = applyWeather(
      [alert],
      new Map(),
      new Map([["humedo", weather("templado", "alta")]]),
    );
    expect(a.myFields.every((f) => !f.weatherFavors)).toBe(true);
  });
});

describe("favoredProblems", () => {
  const entry = (
    name: string,
    crops: ("trigo" | "soja")[],
    temperature: ("frio" | "templado" | "calido")[],
    humidity: ("alta" | "baja")[],
    spread: "corta" | "media" | "larga" = "corta",
  ) => ({
    _id: new ObjectId(),
    name,
    type: "enfermedad",
    crops,
    spread,
    temperature,
    humidity,
  });
  const roya = entry(
    "Roya de la hoja",
    ["trigo"],
    ["templado"],
    ["alta"],
    "larga",
  );
  const mancha = entry("Mancha amarilla", ["trigo"], ["templado"], ["alta"]);
  const fusa = entry("Fusariosis", ["trigo"], [], ["alta"], "media");
  const pulgon = entry("Pulgón verde", ["trigo"], [], ["baja"], "media");
  const sojaOnly = entry(
    "Roya asiática",
    ["soja"],
    ["templado"],
    ["alta"],
    "larga",
  );
  const entries = [fusa, mancha, pulgon, roya, sojaOnly];
  const weather = {
    temperature: "templado",
    humidity: "alta",
  } as WeatherSummary;

  it("lists the crop's problems this weather favors, nearby cases first", () => {
    const list = favoredProblems(
      entries,
      "trigo",
      weather,
      new Set([mancha._id.toHexString()]),
    );
    expect(list.map((p) => [p.name, p.nearby])).toEqual([
      ["Mancha amarilla", true],
      ["Roya de la hoja", false],
      ["Fusariosis", false],
    ]);
  });

  it("is empty without crop or weather", () => {
    expect(favoredProblems(entries, undefined, weather, new Set())).toEqual([]);
    expect(favoredProblems(entries, "trigo", null, new Set())).toEqual([]);
  });
});
