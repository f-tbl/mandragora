import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const { openMeteoUrl, roundCoord } = await import("./zone-weather");

describe("openMeteoUrl", () => {
  it("rounds coordinates to 2 decimals before they leave the server", () => {
    expect(roundCoord(-34.603722)).toBe(-34.6);
    const url = new URL(openMeteoUrl(-33.123456, -61.987654));
    expect(url.searchParams.get("latitude")).toBe("-33.12");
    expect(url.searchParams.get("longitude")).toBe("-61.99");
    expect(url.searchParams.get("past_days")).toBe("14");
    expect(url.searchParams.get("forecast_days")).toBe("0");
  });
});
