import type { Crop } from "@/config/crops";

/** Fill color of a field on the map, by its current crop. */
export const CROP_COLORS: Record<Crop | "none", string> = {
  soja: "#8fcf5c",
  maiz: "#f5c451",
  trigo: "#e39a4f",
  vid: "#c07bb0",
  none: "#c9e3b5",
};
