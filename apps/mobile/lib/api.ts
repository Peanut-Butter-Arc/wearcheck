import { getApiBaseUrl, getDeviceKey } from "./config";
import type {
  AnalysisVerdict,
  ClosetDna,
  ExtractedProduct,
  HealthStatus,
  Profile,
  TryOnJob,
  WardrobeItem,
  WearCheckAnalysis,
} from "./types";

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 25000,
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-Device-Key": getDeviceKey(),
        ...(options.headers || {}),
      },
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errMsg =
        typeof payload?.error === "string"
          ? payload.error
          : `HTTP ${response.status}`;
      throw new Error(errMsg);
    }
    return payload as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out. Please check your internet connection and retry.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchHealth(): Promise<HealthStatus> {
  return apiRequest<HealthStatus>("/api/health");
}

export function seedDemoProfile(): Promise<{
  profile: Profile;
  wardrobeItems: WardrobeItem[];
  analyses: WearCheckAnalysis[];
}> {
  return apiRequest("/api/demo/seed", { method: "POST" });
}

export function fetchProfile(): Promise<{
  profile: Profile;
  stats: {
    wardrobeCount: number;
    analysesCount: number;
    skippedCount: number;
    savedBuyCount: number;
  };
}> {
  return apiRequest("/api/profile");
}

export function uploadProfilePhoto(params: {
  imageBase64: string;
  isAdultConfirmed: boolean;
  consentAccepted: boolean;
  displayName?: string;
}): Promise<{ profile: Profile }> {
  return apiRequest(
    "/api/profile/photo",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    60000,
  );
}

export function updateProfileDisplayName(
  displayName: string,
): Promise<{ profile: Profile }> {
  return apiRequest("/api/profile", {
    method: "PATCH",
    body: JSON.stringify({ displayName }),
  });
}

export function fetchClosetItems(): Promise<{ items: WardrobeItem[] }> {
  return apiRequest("/api/closet/items");
}

export function fetchClosetDna(): Promise<{ dna: ClosetDna }> {
  return apiRequest("/api/closet/dna");
}

export function addClosetItem(params: {
  imageBase64: string;
  hintTitle?: string;
}): Promise<{ item: WardrobeItem; aiSource: "gemini" | "fallback" }> {
  return apiRequest(
    "/api/closet/items",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    60000,
  );
}

export function deleteClosetItem(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/closet/items/${id}`, { method: "DELETE" });
}

export function extractProductUrl(
  url: string,
): Promise<{ product: ExtractedProduct }> {
  return apiRequest("/api/wearcheck/extract-url", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function analyzeCandidateGarment(params: {
  imageBase64?: string;
  sampleUrl?: string;
  productUrl?: string;
  priceUsd?: number | null;
  hintTitle?: string;
}): Promise<{ analysis: WearCheckAnalysis; aiSource: "gemini" | "fallback" }> {
  return apiRequest(
    "/api/wearcheck/analyze",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    65000,
  );
}

export function fetchAnalyses(): Promise<{
  analyses: WearCheckAnalysis[];
  summary: {
    totalCount: number;
    savedCount: number;
    skippedCount: number;
    triedOnCount: number;
    moneySavedUsd: number;
  };
}> {
  return apiRequest("/api/wearcheck/analyses");
}

export function fetchAnalysisById(
  id: string,
): Promise<{ analysis: WearCheckAnalysis }> {
  return apiRequest(`/api/wearcheck/analyses/${id}`);
}

export function updateAnalysisVerdict(
  id: string,
  verdict: AnalysisVerdict,
): Promise<{ analysis: WearCheckAnalysis }> {
  return apiRequest(`/api/wearcheck/analyses/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ verdict }),
  });
}

export function deleteAnalysis(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/wearcheck/analyses/${id}`, {
    method: "DELETE",
  });
}

export function promoteAnalysisToCloset(
  id: string,
): Promise<{ item: WardrobeItem; alreadyInCloset: boolean }> {
  return apiRequest(`/api/wearcheck/analyses/${id}/promote`, {
    method: "POST",
  });
}

export function startTryOn(params: {
  analysisId: string;
  consent: boolean;
}): Promise<{ job: TryOnJob; cacheHit: boolean }> {
  return apiRequest(
    "/api/tryon",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    60000,
  );
}

export function pollTryOnStatus(id: string): Promise<{ job: TryOnJob }> {
  return apiRequest(`/api/tryon/${id}`);
}
