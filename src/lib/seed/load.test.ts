import { describe, expect, it } from "vitest";
import type { CatalogEntrySeed } from "@/models/catalog";
import type { ProductSeed } from "@/models/product";
import { crossCheck } from "./load";

const entry = (over: Partial<CatalogEntrySeed>) =>
  ({
    slug: "roya-asiatica-soja",
    crops: ["soja"],
    organs: ["hoja-enves"],
    colors: ["castaño"],
    symptomTypes: ["pustulas"],
    lookAlikes: [],
    ...over,
  }) as CatalogEntrySeed;

const product = (uses: ProductSeed["uses"]) =>
  ({ slug: "fungicida-x", uses }) as ProductSeed;

describe("crossCheck", () => {
  it("accepts consistent data", () => {
    expect(
      crossCheck({
        catalog: [entry({})],
        products: [
          product([
            {
              crop: "soja",
              catalogSlug: "roya-asiatica-soja",
              dose: "300",
              unit: "ml/ha",
            },
          ]),
        ],
      }),
    ).toEqual([]);
  });

  it("flags unknown look-alikes, form values and duplicate slugs", () => {
    const errors = crossCheck({
      catalog: [
        entry({ lookAlikes: ["no-existe"], colors: ["fucsia"] }),
        entry({}),
      ],
      products: [],
    });
    expect(errors).toHaveLength(3);
    expect(errors.join("\n")).toMatch(/no-existe/);
    expect(errors.join("\n")).toMatch(/fucsia/);
    expect(errors.join("\n")).toMatch(/duplicado/);
  });

  it("flags product uses pointing at a missing entry or the wrong crop", () => {
    const errors = crossCheck({
      catalog: [entry({})],
      products: [
        product([
          { crop: "soja", catalogSlug: "no-existe", dose: "1", unit: "l/ha" },
          {
            crop: "maiz",
            catalogSlug: "roya-asiatica-soja",
            dose: "1",
            unit: "l/ha",
          },
        ]),
      ],
    });
    expect(errors).toHaveLength(2);
  });
});
