import type { GarmentCategory } from "@/lib/types";

export const Theme = {
  bg: "#FAF8F5",
  surface: "#FFFFFF",
  surfaceAlt: "#F3EFE8",
  border: "#E5DFD5",
  ink: "#141413",
  inkSecondary: "#5A5650",
  inkMuted: "#8B857C",
  accent: "#141413",
  accentText: "#FAF8F5",
  emerald: "#15803D",
  emeraldBg: "#DCFCE7",
  amber: "#B45309",
  amberBg: "#FEF3C7",
  crimson: "#B91C1C",
  crimsonBg: "#FEE2E2",
};

export const CATEGORY_LABELS: Record<GarmentCategory | "all", string> = {
  all: "All",
  top: "Tops",
  bottom: "Bottoms",
  outerwear: "Outerwear",
  dress: "Dresses",
  shoes: "Shoes",
  accessory: "Accessories",
};

export function formatCategoryLabel(category: GarmentCategory): string {
  return CATEGORY_LABELS[category] ?? category;
}
