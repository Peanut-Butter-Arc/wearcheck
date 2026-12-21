export type GarmentCategory =
  | "top"
  | "bottom"
  | "outerwear"
  | "dress"
  | "shoes"
  | "accessory";

export type AnalysisVerdict = "pending" | "buy" | "skip";

export type TryOnJobStatus = "pending" | "processing" | "success" | "failed";

export interface Profile {
  id: string;
  deviceKey: string;
  displayName: string;
  basePhotoUrl: string | null;
  basePhotoPath: string | null;
  basePhotoHash: string | null;
  isAdultConfirmed: boolean;
  consentAcceptedAt: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WardrobeItem {
  id: string;
  profileId: string;
  title: string;
  category: GarmentCategory;
  colors: string[];
  styleTags: string[];
  season: string;
  aiSummary: string;
  imageUrl: string;
  imagePath: string | null;
  imageHash: string | null;
  createdAt: string;
}

export interface UnlockedOutfit {
  id: string;
  name: string;
  occasion: string;
  matchedItemIds: string[];
  matchedItemTitles: string[];
  rationale: string;
}

export interface DuplicateWarning {
  hasDuplicate: boolean;
  similarityPct: number;
  matchedItemId: string | null;
  matchedItemTitle: string | null;
  reason: string;
}

export interface CostPerWear {
  priceUsd: number | null;
  estimatedYearWears: number;
  costPerWearUsd: number | null;
  verdictLabel: string;
}

export interface WearCheckAnalysis {
  id: string;
  profileId: string;
  garmentTitle: string;
  garmentCategory: GarmentCategory;
  garmentColors: string[];
  garmentStyleTags: string[];
  garmentImageUrl: string;
  garmentImagePath: string | null;
  garmentHash: string;
  priceUsd: number | null;
  compatibilityScore: number;
  unlockedOutfitsCount: number;
  unlockedOutfits: UnlockedOutfit[];
  duplicateWarning: DuplicateWarning;
  costPerWear: CostPerWear;
  stylistSummary: string;
  verdict: AnalysisVerdict;
  createdAt: string;
  latestTryOn?: TryOnJob | null;
}

export interface TryOnJob {
  id: string;
  profileId: string;
  analysisId: string | null;
  cacheKey: string;
  clothsyJobId: string | null;
  status: TryOnJobStatus;
  resultUrl: string | null;
  resultPath: string | null;
  personImageUrl: string;
  garmentImageUrl: string;
  garmentTitle: string;
  consentConfirmed: boolean;
  isMock: boolean;
  cacheHit?: boolean;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClosetDna {
  totalItems: number;
  versatilityScore: number;
  estimatedOutfitCombos: number;
  neutralPct: number;
  accentPct: number;
  categoryCounts: Record<GarmentCategory, number>;
  topColors: { name: string; count: number }[];
  gapSuggestion: string;
  capsuleSummary: string;
}

export interface ExtractedProduct {
  sourceUrl: string;
  imageUrl: string;
  title: string;
  priceUsd: number | null;
  siteName: string;
}

export interface HealthStatus {
  ok: boolean;
  service: string;
  clothsyMode: "live" | "mock";
  clothsyConfigured: boolean;
  clothsyCreditsRemaining: number | null;
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  storageDriver: "supabase" | "local";
  timestamp: string;
}
