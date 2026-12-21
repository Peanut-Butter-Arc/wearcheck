import { sha256Hex } from "./crypto";
import type {
  Profile,
  TryOnJob,
  WardrobeItem,
  WearCheckAnalysis,
} from "./types";

export const DEMO_DEVICE_KEY = "demo-alex";

export function buildDemoSeedPayload(profileId: string): {
  profilePatch: Partial<Profile>;
  wardrobeItems: Omit<WardrobeItem, "createdAt">[];
  analyses: Omit<WearCheckAnalysis, "createdAt">[];
  tryOnJobs: Omit<TryOnJob, "createdAt" | "updatedAt">[];
} {
  const basePhotoUrl = "/demo/alex-base.jpg";
  const basePhotoHash = sha256Hex("demo-alex-base-v1");
  const candidateJacketUrl = "/demo/candidate-olive-jacket.jpg";
  const candidateJacketHash = sha256Hex("demo-candidate-olive-jacket-v1");
  const tryOnResultUrl = "/demo/alex-tryon-olive.jpg";

  const teeId = "11111111-1111-4111-8111-111111111101";
  const chinosId = "11111111-1111-4111-8111-111111111102";
  const sneakersId = "11111111-1111-4111-8111-111111111103";
  const darkJeansId = "11111111-1111-4111-8111-111111111104";
  const blackOvershirtId = "11111111-1111-4111-8111-111111111105";

  const wardrobeItems: Omit<WardrobeItem, "createdAt">[] = [
    {
      id: teeId,
      profileId,
      title: "Heavyweight White Tee",
      category: "top",
      colors: ["White"],
      styleTags: ["Minimal", "Essential", "Casual"],
      season: "All-season",
      aiSummary: "Clean heavyweight cotton crewneck base ideal under overshirts.",
      imageUrl: "/demo/closet-white-tee.jpg",
      imagePath: null,
      imageHash: sha256Hex("demo-closet-white-tee"),
    },
    {
      id: chinosId,
      profileId,
      title: "Tailored Beige Chinos",
      category: "bottom",
      colors: ["Beige", "Sand"],
      styleTags: ["Smart Casual", "Clean"],
      season: "All-season",
      aiSummary: "Straight-fit neutral trousers that pair effortlessly with earth and olive tones.",
      imageUrl: "/demo/closet-beige-chinos.jpg",
      imagePath: null,
      imageHash: sha256Hex("demo-closet-beige-chinos"),
    },
    {
      id: sneakersId,
      profileId,
      title: "Minimalist White Leather Sneakers",
      category: "shoes",
      colors: ["White"],
      styleTags: ["Minimal", "Urban"],
      season: "All-season",
      aiSummary: "Crisp low-top leather sneakers that elevate casual outfits cleanly.",
      imageUrl: "/demo/closet-white-sneakers.jpg",
      imagePath: null,
      imageHash: sha256Hex("demo-closet-white-sneakers"),
    },
    {
      id: darkJeansId,
      profileId,
      title: "Dark Indigo Straight Jeans",
      category: "bottom",
      colors: ["Dark Indigo"],
      styleTags: ["Casual", "Denim"],
      season: "All-season",
      aiSummary: "Classic dark selvedge denim for sharp contrast with light tees and olive.",
      imageUrl: "/demo/closet-dark-jeans.jpg",
      imagePath: null,
      imageHash: sha256Hex("demo-closet-dark-jeans"),
    },
    {
      id: blackOvershirtId,
      profileId,
      title: "Structured Black Overshirt",
      category: "outerwear",
      colors: ["Black"],
      styleTags: ["Urban", "Layering"],
      season: "Fall / Winter",
      aiSummary: "Utilitarian outer layer with a similar silhouette to lightweight field jackets.",
      imageUrl: "/demo/closet-black-overshirt.jpg",
      imagePath: null,
      imageHash: sha256Hex("demo-closet-black-overshirt"),
    },
  ];

  const analysisId = "22222222-2222-4222-8222-222222222201";
  const analyses: Omit<WearCheckAnalysis, "createdAt">[] = [
    {
      id: analysisId,
      profileId,
      garmentTitle: "Olive Green Utility Field Jacket",
      garmentCategory: "outerwear",
      garmentColors: ["Olive Green"],
      garmentStyleTags: ["Utility", "Smart Casual", "Layering"],
      garmentImageUrl: candidateJacketUrl,
      garmentImagePath: null,
      garmentHash: candidateJacketHash,
      priceUsd: 68,
      compatibilityScore: 91,
      unlockedOutfitsCount: 3,
      unlockedOutfits: [
        {
          id: "demo-outfit-1",
          name: "Earth-Tone Smart Casual",
          occasion: "Office / Lunch",
          matchedItemIds: [teeId, chinosId, sneakersId],
          matchedItemTitles: [
            "Heavyweight White Tee",
            "Tailored Beige Chinos",
            "Minimalist White Leather Sneakers",
          ],
          rationale:
            "Olive green contrasts warmly with sand chinos while white keeps the palette crisp.",
        },
        {
          id: "demo-outfit-2",
          name: "Urban Evening",
          occasion: "Casual Night Out",
          matchedItemIds: [teeId, darkJeansId, sneakersId],
          matchedItemTitles: [
            "Heavyweight White Tee",
            "Dark Indigo Straight Jeans",
            "Minimalist White Leather Sneakers",
          ],
          rationale:
            "Dark indigo denim anchors the olive overshirt instantly over your white tee.",
        },
        {
          id: "demo-outfit-3",
          name: "Weekend Light Layer",
          occasion: "Coffee / Travel",
          matchedItemIds: [chinosId, sneakersId],
          matchedItemTitles: [
            "Tailored Beige Chinos",
            "Minimalist White Leather Sneakers",
          ],
          rationale: "Works effortlessly as a transitional outer layer without clashing.",
        },
      ],
      duplicateWarning: {
        hasDuplicate: true,
        similarityPct: 68,
        matchedItemId: blackOvershirtId,
        matchedItemTitle: "Structured Black Overshirt",
        reason:
          "Shares a similar utility pocket silhouette, though olive green opens lighter daytime pairings than black.",
      },
      costPerWear: {
        priceUsd: 68,
        estimatedYearWears: 42,
        costPerWearUsd: 1.62,
        verdictLabel: "Strong cost-per-wear",
      },
      stylistSummary:
        "High closet compatibility (91%): unlocks 3 complete outfits right away, bringing cost-per-wear down to $1.62 if it rotates alongside your black overshirt.",
      verdict: "pending",
    },
  ];

  const tryOnJobs: Omit<TryOnJob, "createdAt" | "updatedAt">[] = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      profileId,
      analysisId,
      cacheKey: sha256Hex(`${basePhotoHash}:${candidateJacketHash}`),
      clothsyJobId: "demo_cached_olive_jacket",
      status: "success",
      resultUrl: tryOnResultUrl,
      resultPath: null,
      personImageUrl: basePhotoUrl,
      garmentImageUrl: candidateJacketUrl,
      garmentTitle: "Olive Green Utility Field Jacket",
      consentConfirmed: true,
      isMock: false,
      errorMessage: null,
    },
  ];

  return {
    profilePatch: {
      displayName: "Alex (Demo)",
      basePhotoUrl,
      basePhotoPath: null,
      basePhotoHash,
      isAdultConfirmed: true,
      consentAcceptedAt: new Date().toISOString(),
      isDemo: true,
    },
    wardrobeItems,
    analyses,
    tryOnJobs,
  };
}
