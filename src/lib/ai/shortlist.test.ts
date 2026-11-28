import { describe, expect, it } from "vitest";
import type { Extraction } from "@/models/diagnosis";
import { catalogEntry } from "@/test/fixtures";
import { buildShortlist, SHORTLIST_SIZE } from "./shortlist";

const emptyForm = { organs: [], colors: [], symptomTypes: [], weather: [] };

const extraction = (findings: Extraction["findings"]): Extraction => ({
  photoCheck: { status: "ok", detectedCrop: null, message: "" },
  findings,
  organisms: [],
  notVisible: [],
  summary: "",
});

const finding = (
  organ: string,
  symptomType: string,
  confidence: "alta" | "media" | "baja" = "alta",
): Extraction["findings"][number] => ({
  organ,
  symptomType,
  colors: [],
  description: "",
  confidence,
  source: "foto",
});

// 14 entries on the leaf; slugs sort in creation order.
const leaf = Array.from({ length: 14 }, (_, i) =>
  catalogEntry({
    slug: `hoja-${String(i).padStart(2, "0")}`,
    organs: ["hoja-haz"],
    colors: [],
    symptomTypes: ["manchas"],
  }),
);
const pustule = catalogEntry({
  slug: "roya",
  organs: ["hoja-enves"],
  colors: [],
  symptomTypes: ["pustulas"],
  lookAlikes: ["raiz-01"],
});
const roots = [0, 1].map((i) =>
  catalogEntry({
    slug: `raiz-${String(i).padStart(2, "0")}`,
    organs: ["raiz"],
    colors: [],
    symptomTypes: ["marchitez"],
  }),
);
const entries = [...leaf, pustule, ...roots].sort((a, b) =>
  a.slug.localeCompare(b.slug),
);
const id = (e: { _id: { toHexString(): string } }) => e._id.toHexString();

describe("buildShortlist", () => {
  it("sends the whole catalog when it's small", () => {
    const small = entries.slice(0, SHORTLIST_SIZE);
    expect(
      buildShortlist({
        entries: small,
        extraction: extraction([finding("raiz", "marchitez")]),
        forms: [emptyForm],
        previous: [],
      }),
    ).toEqual({ ids: small.map(id), scope: "full" });
  });

  it("sends the whole catalog when nothing scores", () => {
    const r = buildShortlist({
      entries,
      extraction: extraction([]),
      forms: [emptyForm],
      previous: [],
    });
    expect(r.scope).toBe("full");
  });

  it("ranks by match, caps the top and adds look-alikes of the best ones", () => {
    const r = buildShortlist({
      entries,
      extraction: extraction([finding("hoja-enves", "pustulas")]),
      forms: [{ ...emptyForm, organs: ["hoja-haz"] }],
      previous: [],
    });
    expect(r.scope).toBe("shortlist");
    expect(r.ids).toContain(id(pustule));
    // Look-alike of the top entry, even though it scores 0.
    expect(r.ids).toContain(id(roots[1]));
    expect(r.ids).not.toContain(id(roots[0]));
    // Roya + 9 leaf entries + its look-alike.
    expect(r.ids).toHaveLength(SHORTLIST_SIZE + 1);
  });

  it("weighs low-confidence findings less than high ones", () => {
    const r = buildShortlist({
      entries,
      extraction: extraction([
        finding("raiz", "marchitez", "alta"),
        finding("hoja-haz", "manchas", "baja"),
      ]),
      forms: [emptyForm],
      previous: [],
    });
    expect(r.ids).toEqual(expect.arrayContaining(roots.map(id)));
  });

  it("never drops what the previous round had", () => {
    const r = buildShortlist({
      entries,
      extraction: extraction([finding("raiz", "marchitez")]),
      forms: [emptyForm],
      previous: [id(pustule)],
    });
    expect(r.ids).toEqual(
      expect.arrayContaining([id(pustule), ...roots.map(id)]),
    );
  });
});

describe("buildShortlist with field risk", () => {
  // 14 leaf entries tie on score: only the first 10 by slug make the top.
  const leafFinding = extraction([finding("hoja-haz", "manchas")]);
  const lastLeaf = leaf[13];

  it("adds a risk problem past the top 10 if it matches something observed", () => {
    const without = buildShortlist({
      entries,
      extraction: leafFinding,
      forms: [emptyForm],
      previous: [],
    });
    expect(without.ids).not.toContain(id(lastLeaf));
    const withRisk = buildShortlist({
      entries,
      extraction: leafFinding,
      forms: [emptyForm],
      previous: [],
      risk: [id(lastLeaf)],
    });
    expect(withRisk.ids).toContain(id(lastLeaf));
  });

  it("doesn't add a risk problem that matches nothing observed", () => {
    const r = buildShortlist({
      entries,
      extraction: leafFinding,
      forms: [emptyForm],
      previous: [],
      risk: [id(roots[1])],
    });
    expect(r.ids).not.toContain(id(roots[1]));
  });
});
