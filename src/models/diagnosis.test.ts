import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  type DiagnosisDoc,
  lastRoundOutputSchema,
  parseAnswerRoundFormData,
  parseCreateDiagnosisFormData,
  pendingRoundOf,
  toPublicDiagnosis,
} from "./diagnosis";

describe("toPublicDiagnosis", () => {
  // AGENTS rule 3: do not delete this test.
  it("never includes coordinates", () => {
    const doc: DiagnosisDoc = {
      _id: new ObjectId(),
      role: "user",
      crop: "soja",
      photoIds: [new ObjectId()],
      form: { organs: [], colors: [], symptomTypes: [], weather: [] },
      location: { type: "Point", coordinates: [-60.64, -32.95] },
      rounds: [],
      status: "pending",
      usage: [],
      createdAt: new Date(),
    };
    const json = JSON.stringify(toPublicDiagnosis(doc));
    expect(json).not.toContain("coordinates");
    expect(json).not.toContain("location");
    expect(json).not.toContain("-60.64");
  });
});

describe("parseCreateDiagnosisFormData", () => {
  const photo = (type = "image/jpeg", size = 10) =>
    new File([new Uint8Array(size)], "a.jpg", { type });

  it("parses the form, location and photos", () => {
    const fd = new FormData();
    fd.set("crop", "soja");
    fd.append("organs", "hoja-enves");
    fd.append("organs", "tallo");
    fd.set("lat", "-32.95");
    fd.set("lng", "-60.64");
    fd.append("photos", photo());
    const r = parseCreateDiagnosisFormData(fd);
    expect(r.success).toBe(true);
    expect(r.data?.form.organs).toEqual(["hoja-enves", "tallo"]);
    expect(r.data?.location).toEqual({ lat: -32.95, lng: -60.64 });
    expect(r.data?.photos).toHaveLength(1);
  });

  it("rejects unknown crops, unknown chips, too many photos and non-images", () => {
    const base = () => {
      const fd = new FormData();
      fd.set("crop", "soja");
      return fd;
    };
    const badCrop = base();
    badCrop.set("crop", "arroz");
    const badChip = base();
    badChip.append("colors", "fucsia");
    const tooMany = base();
    for (let i = 0; i < 6; i++) tooMany.append("photos", photo());
    const notImage = base();
    notImage.append("photos", photo("application/pdf"));
    for (const fd of [badCrop, badChip, tooMany, notImage]) {
      expect(parseCreateDiagnosisFormData(fd).success).toBe(false);
    }
  });
});

describe("lastRoundOutputSchema", () => {
  it("does not accept needs_info", () => {
    const r = lastRoundOutputSchema.safeParse({
      outcome: {
        status: "needs_info",
        askFields: [],
        questions: [],
        photoRequests: [],
      },
    });
    expect(r.success).toBe(false);
  });
});

describe("parseAnswerRoundFormData", () => {
  const id = new ObjectId().toHexString();

  it("maps q0..q2 to index-aligned answers, null when unanswered", () => {
    const fd = new FormData();
    fd.set("q1", "Sí");
    fd.set("q2", "");
    fd.append("organs", "hoja-enves");
    const r = parseAnswerRoundFormData(id, fd);
    expect(r.data?.answers).toEqual([null, "Sí", null]);
    expect(r.data?.form.organs).toEqual(["hoja-enves"]);
  });

  it("rejects an invalid id and unknown chips", () => {
    expect(parseAnswerRoundFormData("nope", new FormData()).success).toBe(
      false,
    );
    const fd = new FormData();
    fd.append("weather", "nieve");
    expect(parseAnswerRoundFormData(id, fd).success).toBe(false);
  });
});

describe("pendingRoundOf", () => {
  const needsInfo = {
    status: "needs_info" as const,
    askFields: ["phenology" as const],
    questions: [1, 2, 3, 4].map((n) => ({
      question: `¿Pregunta ${n}?`,
      options: ["Sí", "No"],
    })),
    photoRequests: ["Foto del envés"],
  };
  const doc = (over: Partial<DiagnosisDoc>): DiagnosisDoc => ({
    _id: new ObjectId(),
    role: "user",
    crop: "soja",
    photoIds: [],
    form: { organs: [], colors: [], symptomTypes: [], weather: [] },
    rounds: [{ output: needsInfo }],
    status: "pending",
    usage: [],
    createdAt: new Date(),
    ...over,
  });
  const answers = {
    form: { organs: [], colors: [], symptomTypes: [], weather: [] },
    questions: [],
    photoIds: [],
  };

  it("returns the unanswered round 1, capped at 3 questions", () => {
    const r = pendingRoundOf(doc({}));
    expect(r?.askFields).toEqual(["phenology"]);
    expect(r?.questions).toHaveLength(3);
    expect(toPublicDiagnosis(doc({})).pendingRound).toEqual(r);
  });

  // Round cut (AGENTS rule 6): once round 1 is answered nothing else can be asked.
  it("is null once answered, after round 2 or when not pending", () => {
    expect(
      pendingRoundOf(doc({ rounds: [{ output: needsInfo, answers }] })),
    ).toBeNull();
    expect(
      pendingRoundOf(
        doc({ rounds: [{ output: needsInfo }, { output: needsInfo }] }),
      ),
    ).toBeNull();
    expect(pendingRoundOf(doc({ status: "rejected" }))).toBeNull();
  });
});
