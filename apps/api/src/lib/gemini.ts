import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getAppConfig } from "./env";
import type {
  CostPerWear,
  DuplicateWarning,
  GarmentCategory,
  UnlockedOutfit,
  WardrobeItem,
} from "./types";

const GARMENT_CATEGORIES = [
  "top",
  "bottom",
  "outerwear",
  "dress",
  "shoes",
  "accessory",
] as const;

const WardrobeTaggingSchema = z.object({
  title: z.string().min(2).max(120),
  category: z.enum(GARMENT_CATEGORIES),
  colors: z.array(z.string()).min(1).max(4),
  styleTags: z.array(z.string()).min(1).max(5),
  season: z.string().min(2).max(40),
  aiSummary: z.string().min(5).max(240),
});

const PurchaseAnalysisSchema = z.object({
  garmentTitle: z.string().min(2).max(120),
  garmentCategory: z.enum(GARMENT_CATEGORIES),
  garmentColors: z.array(z.string()).min(1).max(4),
  garmentStyleTags: z.array(z.string()).min(1).max(5),
  compatibilityScore: z.number().int().min(0).max(100),
  unlockedOutfits: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        occasion: z.string(),
        matchedItemIds: z.array(z.string()),
        matchedItemTitles: z.array(z.string()),
        rationale: z.string(),
      }),
    )
    .max(6),
  duplicateWarning: z.object({
    hasDuplicate: z.boolean(),
    similarityPct: z.number().int().min(0).max(100),
    matchedItemId: z.string().nullable(),
    matchedItemTitle: z.string().nullable(),
    reason: z.string(),
  }),
  estimatedYearWears: z.number().int().min(1).max(180),
  stylistSummary: z.string().min(10).max(400),
});

export type WardrobeTaggingResult = z.infer<typeof WardrobeTaggingSchema> & {
  aiSource: "gemini" | "fallback";
};

export interface PurchaseCandidateAnalysisResult {
  garmentTitle: string;
  garmentCategory: GarmentCategory;
  garmentColors: string[];
  garmentStyleTags: string[];
  compatibilityScore: number;
  unlockedOutfitsCount: number;
  unlockedOutfits: UnlockedOutfit[];
  duplicateWarning: DuplicateWarning;
  costPerWear: CostPerWear;
  stylistSummary: string;
  aiSource: "gemini" | "fallback";
}

function getGeminiClient(): GoogleGenAI | null {
  const { geminiApiKey } = getAppConfig();
  if (!geminiApiKey) return null;
  return new GoogleGenAI({ apiKey: geminiApiKey });
}

export function computeCostPerWear(
  priceUsd: number | null,
  estimatedYearWears: number,
): CostPerWear {
  const safeWears = Math.max(1, Math.min(180, Math.round(estimatedYearWears)));
  if (priceUsd == null || Number.isNaN(priceUsd) || priceUsd <= 0) {
    return {
      priceUsd: null,
      estimatedYearWears: safeWears,
      costPerWearUsd: null,
      verdictLabel: `${safeWears} est. wears/yr`,
    };
  }

  const cpw = Number((priceUsd / safeWears).toFixed(2));
  let verdictLabel = "Balanced investment";
  if (cpw <= 1.5) verdictLabel = "Excellent value (frequent wear)";
  else if (cpw <= 3.5) verdictLabel = "Strong cost-per-wear";
  else verdictLabel = "High cost-per-wear — think twice";

  return {
    priceUsd: Number(priceUsd.toFixed(2)),
    estimatedYearWears: safeWears,
    costPerWearUsd: cpw,
    verdictLabel,
  };
}

export async function analyzeWardrobeGarment(params: {
  imageBuffer: Buffer;
  mimeType: "image/jpeg" | "image/png";
  hintTitle?: string;
}): Promise<WardrobeTaggingResult> {
  const client = getGeminiClient();
  if (client) {
    const jsonSchema = z.toJSONSchema(WardrobeTaggingSchema);
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"] as const;

    for (const model of modelsToTry) {
      try {
        const interaction = await client.interactions.create({
          model,
          store: false,
          input: [
            {
              type: "text",
              text: [
                "You are WearCheck's fashion closet cataloger. Analyze this garment photo.",
                "Return concise English labels for title, colors, styleTags, season, and aiSummary, while keeping `category` strictly one of: top, bottom, outerwear, dress, shoes, accessory.",
                params.hintTitle ? `User hint title: "${params.hintTitle}"` : "",
              ]
                .filter(Boolean)
                .join("\n"),
            },
            {
              type: "image",
              data: params.imageBuffer.toString("base64"),
              mime_type: params.mimeType,
            },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: jsonSchema,
          },
        });

        const raw = interaction.output_text;
        if (raw) {
          const parsed = WardrobeTaggingSchema.parse(JSON.parse(raw));
          return { ...parsed, aiSource: "gemini" };
        }
      } catch (error) {
        console.warn(`Gemini wardrobe tagging failed on ${model}:`, error);
      }
    }
  }

  return buildFallbackWardrobeTag(params.hintTitle);
}

export async function analyzePurchaseCandidate(params: {
  imageBuffer: Buffer;
  mimeType: "image/jpeg" | "image/png";
  wardrobeItems: WardrobeItem[];
  priceUsd: number | null;
  hintTitle?: string;
}): Promise<PurchaseCandidateAnalysisResult> {
  const client = getGeminiClient();

  if (client) {
    const closetSummary = params.wardrobeItems.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      colors: item.colors,
      styleTags: item.styleTags,
      season: item.season,
    }));

    const jsonSchema = z.toJSONSchema(PurchaseAnalysisSchema);
    // Prefer gemini-3.5-flash-lite first for sub-3s mobile latency, with gemini-4-hydrogen fallback
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"] as const;

    for (const model of modelsToTry) {
      try {
        const interaction = await client.interactions.create({
          model,
          store: false,
          input: [
            {
              type: "text",
              text: [
                "You are WearCheck, an expert personal stylist and anti-regret shopping copilot.",
                "Inspect the candidate garment image and compare it against the shopper's current digital closet JSON below.",
                "Rules:",
                "1. Use natural English for all user-facing strings (garmentTitle, colors, styleTags, outfit names, occasion, rationale, duplicateWarning.reason, stylistSummary).",
                "2. `garmentCategory` must be one of: top, bottom, outerwear, dress, shoes, accessory.",
                "3. Only reference REAL `id` and `title` values from the shopper's closet JSON in `unlockedOutfits` and `duplicateWarning.matchedItemId`.",
                "4. Check honestly for duplicates: if the closet already contains a very similar item in category + color/silhouette, set `duplicateWarning.hasDuplicate = true` and explain why.",
                "5. Score `compatibilityScore` (0-100) based on how many harmonious outfits it creates with existing closet items.",
                "6. Estimate realistic annual wears (`estimatedYearWears`) for cost-per-wear.",
                params.hintTitle ? `Optional candidate hint: "${params.hintTitle}"` : "",
                params.priceUsd != null ? `Price in USD: ${params.priceUsd}` : "",
                `Current Closet (${closetSummary.length} items): ${JSON.stringify(closetSummary)}`,
              ]
                .filter(Boolean)
                .join("\n"),
            },
            {
              type: "image",
              data: params.imageBuffer.toString("base64"),
              mime_type: params.mimeType,
            },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: jsonSchema,
          },
        });

        const raw = interaction.output_text;
        if (raw) {
          const parsed = PurchaseAnalysisSchema.parse(JSON.parse(raw));
          const validIds = new Set(params.wardrobeItems.map((i) => i.id));
          const normalizedOutfits = parsed.unlockedOutfits.map((outfit, idx) => ({
            ...outfit,
            id: outfit.id || `outfit-${idx + 1}`,
            matchedItemIds: outfit.matchedItemIds.filter((id) => validIds.has(id)),
          }));

          return {
            garmentTitle: parsed.garmentTitle,
            garmentCategory: parsed.garmentCategory,
            garmentColors: parsed.garmentColors,
            garmentStyleTags: parsed.garmentStyleTags,
            compatibilityScore: parsed.compatibilityScore,
            unlockedOutfitsCount: normalizedOutfits.length,
            unlockedOutfits: normalizedOutfits,
            duplicateWarning: {
              ...parsed.duplicateWarning,
              matchedItemId:
                parsed.duplicateWarning.matchedItemId &&
                validIds.has(parsed.duplicateWarning.matchedItemId)
                  ? parsed.duplicateWarning.matchedItemId
                  : null,
            },
            costPerWear: computeCostPerWear(
              params.priceUsd,
              parsed.estimatedYearWears,
            ),
            stylistSummary: parsed.stylistSummary,
            aiSource: "gemini",
          };
        }
      } catch (error) {
        console.warn(`Gemini purchase analysis failed on ${model}:`, error);
      }
    }
  }

  return buildFallbackPurchaseAnalysis(
    params.wardrobeItems,
    params.priceUsd,
    params.hintTitle,
  );
}

function buildFallbackWardrobeTag(hintTitle?: string): WardrobeTaggingResult {
  const lower = (hintTitle || "").toLowerCase();
  let category: GarmentCategory = "top";
  if (/jean|pant|chino|trouser|falda|skirt|short/.test(lower)) category = "bottom";
  else if (/jacket|chaqueta|coat|abrigo|blazer|hoodie|overshirt/.test(lower))
    category = "outerwear";
  else if (/sneaker|shoe|boot|zapato|tenis|bota/.test(lower)) category = "shoes";
  else if (/dress|vestido/.test(lower)) category = "dress";

  return {
    title: hintTitle?.trim() || "Scanned Garment",
    category,
    colors: ["Neutral"],
    styleTags: ["Casual", "Versatile"],
    season: "All-season",
    aiSummary:
      "Classified in local fallback mode. Configure GEMINI_API_KEY for full multimodal vision tagging.",
    aiSource: "fallback",
  };
}

function buildFallbackPurchaseAnalysis(
  wardrobeItems: WardrobeItem[],
  priceUsd: number | null,
  hintTitle?: string,
): PurchaseCandidateAnalysisResult {
  const title = hintTitle?.trim() || "Candidate Garment";
  const lower = title.toLowerCase();

  let category: GarmentCategory = "outerwear";
  if (/tee|camisa|shirt|blouse|top|sweater|knit/.test(lower)) category = "top";
  else if (/jean|pant|chino|trouser|skirt|short/.test(lower)) category = "bottom";
  else if (/sneaker|shoe|boot|loafer/.test(lower)) category = "shoes";
  else if (/dress/.test(lower)) category = "dress";

  const bottoms = wardrobeItems.filter((i) => i.category === "bottom");
  const tops = wardrobeItems.filter((i) => i.category === "top");
  const shoes = wardrobeItems.filter((i) => i.category === "shoes");

  const outfits: UnlockedOutfit[] = [];
  const primaryBottom = bottoms[0];
  const primaryTop = tops[0];
  const primaryShoes = shoes[0];

  if (category === "outerwear" && primaryTop && primaryBottom) {
    outfits.push({
      id: "outfit-smart-casual",
      name: "Daily Smart Casual",
      occasion: "Relaxed Office / Lunch",
      matchedItemIds: [primaryTop.id, primaryBottom.id, ...(primaryShoes ? [primaryShoes.id] : [])],
      matchedItemTitles: [
        primaryTop.title,
        primaryBottom.title,
        ...(primaryShoes ? [primaryShoes.title] : []),
      ],
      rationale: "Balances neutral layers effortlessly with staples you already own.",
    });
  }
  if (bottoms[1] || primaryBottom) {
    const b = bottoms[1] || primaryBottom;
    const t = tops[1] || primaryTop;
    const ids = [b?.id, t?.id].filter((x): x is string => Boolean(x));
    const titles = [b?.title, t?.title].filter((x): x is string => Boolean(x));
    if (ids.length > 0) {
      outfits.push({
        id: "outfit-weekend",
        name: "Urban Weekend",
        occasion: "Coffee / Walk",
        matchedItemIds: ids,
        matchedItemTitles: titles,
        rationale: "Pairs cleanly with high-rotation closet items without repeating silhouettes.",
      });
    }
  }

  const sameCategory = wardrobeItems.find((i) => i.category === category);
  const similarColor = sameCategory
    ? sameCategory.colors.some((c) => lower.includes(c.toLowerCase()))
    : false;

  const hasDuplicate = Boolean(sameCategory && similarColor);
  const score = wardrobeItems.length === 0 ? 55 : Math.min(94, 62 + outfits.length * 14);
  const estWears = Math.max(12, 16 + outfits.length * 10);

  return {
    garmentTitle: title,
    garmentCategory: category,
    garmentColors: ["Olive", "Neutral"],
    garmentStyleTags: ["Casual", "Layering", "Versatile"],
    compatibilityScore: score,
    unlockedOutfitsCount: outfits.length,
    unlockedOutfits: outfits,
    duplicateWarning: hasDuplicate && sameCategory
      ? {
          hasDuplicate: true,
          similarityPct: 78,
          matchedItemId: sameCategory.id,
          matchedItemTitle: sameCategory.title,
          reason: `You already own "${sameCategory.title}" in a very similar category and palette.`,
        }
      : {
          hasDuplicate: false,
          similarityPct: sameCategory ? 28 : 0,
          matchedItemId: sameCategory?.id ?? null,
          matchedItemTitle: sameCategory?.title ?? null,
          reason: "Does not closely duplicate any item currently in your closet.",
        },
    costPerWear: computeCostPerWear(priceUsd, estWears),
    stylistSummary:
      outfits.length > 0
        ? `Unlocks ${outfits.length} ready-to-wear outfits with pieces you already own for instant wardrobe versatility.`
        : "Add a few staples to your closet for richer outfit matching.",
    aiSource: "fallback",
  };
}
