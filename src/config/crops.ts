export const CROPS = ["soja", "maiz", "trigo", "vid"] as const;
export type Crop = (typeof CROPS)[number];

export const CROP_LABELS: Record<Crop, string> = {
  soja: "Soja",
  maiz: "Maíz",
  trigo: "Trigo",
  vid: "Vid",
};
