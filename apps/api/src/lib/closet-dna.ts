import type { ClosetDna, GarmentCategory, WardrobeItem } from "./types";

const NEUTRAL_KEYWORDS = [
  "black",
  "white",
  "gray",
  "grey",
  "beige",
  "sand",
  "cream",
  "ivory",
  "navy",
  "indigo",
  "brown",
  "tan",
  "camel",
  "taupe",
  "charcoal",
  "olive",
  "khaki",
  "neutral",
  "denim",
];

function isNeutralColor(color: string): boolean {
  const lower = color.toLowerCase();
  return NEUTRAL_KEYWORDS.some((kw) => lower.includes(kw));
}

export function computeClosetDna(items: WardrobeItem[]): ClosetDna {
  const categoryCounts: Record<GarmentCategory, number> = {
    top: 0,
    bottom: 0,
    outerwear: 0,
    dress: 0,
    shoes: 0,
    accessory: 0,
  };

  const colorMap = new Map<string, number>();
  let neutralHits = 0;
  let totalColorTags = 0;

  for (const item of items) {
    categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1;
    for (const rawColor of item.colors) {
      const clean = rawColor.trim();
      if (!clean) continue;
      totalColorTags += 1;
      if (isNeutralColor(clean)) neutralHits += 1;
      colorMap.set(clean, (colorMap.get(clean) ?? 0) + 1);
    }
  }

  const neutralPct =
    totalColorTags > 0 ? Math.round((neutralHits / totalColorTags) * 100) : 0;
  const accentPct = totalColorTags > 0 ? Math.max(0, 100 - neutralPct) : 0;

  const topColors = Array.from(colorMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const tops = categoryCounts.top;
  const bottoms = categoryCounts.bottom;
  const outer = categoryCounts.outerwear;
  const shoes = Math.max(1, categoryCounts.shoes);
  const dresses = categoryCounts.dress;

  const baseCombos = tops * bottoms * shoes;
  const layeredCombos = tops * bottoms * outer;
  const dressCombos = dresses * (shoes + outer);
  const estimatedOutfitCombos = baseCombos + layeredCombos + dressCombos;

  // Balance & versatility score (0–100)
  const coreCategoriesFilled = [
    tops > 0,
    bottoms > 0,
    outer > 0,
    categoryCounts.shoes > 0,
  ].filter(Boolean).length;

  let versatilityScore = 25;
  if (items.length > 0) {
    const coveragePoints = coreCategoriesFilled * 16; // up to 64
    const comboPoints = Math.min(26, estimatedOutfitCombos * 2);
    const neutralBonus = neutralPct >= 55 && neutralPct <= 90 ? 10 : 5;
    versatilityScore = Math.min(
      98,
      Math.max(20, coveragePoints + comboPoints + neutralBonus),
    );
  }

  let gapSuggestion =
    "Your capsule foundation is balanced — look for high-versatility accent layers.";
  if (items.length === 0) {
    gapSuggestion =
      "Scan 3–5 everyday staples (tee, jeans, sneakers) to unlock accurate WearCheck matching.";
  } else if (tops === 0) {
    gapSuggestion =
      "Missing core tops — adding 2 neutral tees or shirts will multiply your wearable outfits.";
  } else if (bottoms === 0) {
    gapSuggestion =
      "Missing bottoms — tailored trousers or dark denim will anchor your existing tops.";
  } else if (outer === 0) {
    gapSuggestion =
      "No outerwear logged yet — a lightweight overshirt or blazer would double your outfit range.";
  } else if (categoryCounts.shoes === 0) {
    gapSuggestion =
      "Add 1–2 go-to pairs of shoes so WearCheck can complete head-to-toe outfits.";
  } else if (neutralPct >= 90) {
    gapSuggestion =
      "Your wardrobe is nearly 100% neutrals — one muted earth or accent layer adds fresh contrast without clashing.";
  } else if (tops < bottoms) {
    gapSuggestion =
      "You have more bottoms than tops — a versatile knit or button-down unlocks the highest cost-per-wear.";
  }

  const capsuleSummary =
    items.length === 0
      ? "Empty closet — start scanning items to build your Capsule DNA."
      : `${items.length} pieces generate ~${estimatedOutfitCombos} wearable combos (${neutralPct}% neutral / ${accentPct}% accent).`;

  return {
    totalItems: items.length,
    versatilityScore,
    estimatedOutfitCombos,
    neutralPct,
    accentPct,
    categoryCounts,
    topColors,
    gapSuggestion,
    capsuleSummary,
  };
}
