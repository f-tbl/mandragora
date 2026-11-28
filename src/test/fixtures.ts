import { ObjectId } from "mongodb";
import type { CatalogEntryDoc } from "@/models/catalog";
import type { ProductDoc } from "@/models/product";

export function catalogEntry(
  over: Partial<CatalogEntryDoc> = {},
): CatalogEntryDoc {
  return {
    _id: new ObjectId(),
    slug: "roya-asiatica-soja",
    crops: ["soja"],
    type: "enfermedad",
    name: "Roya asiática de la soja",
    scientificName: "Phakopsora pachyrhizi",
    causalAgent: "hongo",
    organs: ["hoja-enves"],
    colors: ["castaño"],
    symptomTypes: ["pustulas"],
    description: "Pústulas en el envés.",
    conditions: "Mojado foliar prolongado.",
    temperature: [],
    humidity: ["alta"],
    phenology: "Desde R1.",
    spread: "larga",
    lookAlikes: [],
    management: { practices: ["Monitorear el tercio inferior"] },
    sources: [{ title: "INTA", url: "https://inta.gob.ar/x" }],
    reviewed: true,
    updatedAt: new Date("2026-11-01"),
    ...over,
  };
}

export function product(
  catalogId: ObjectId,
  over: Partial<ProductDoc> = {},
): ProductDoc {
  return {
    _id: new ObjectId(),
    origin: "internal",
    commercialName: "Fungicida X",
    activeIngredients: ["azoxistrobina 20%"],
    senasaRegistration: "12.345",
    uses: [{ crop: "soja", catalogId, dose: "300", unit: "ml/ha" }],
    verification: {
      status: "verified",
      sources: [{ url: "https://casafe.org/x", excerpt: "300 ml/ha" }],
      checkedAt: new Date("2026-11-01"),
      expiresAt: new Date("2027-01-30"),
    },
    createdAt: new Date("2026-11-01"),
    ...over,
  };
}
