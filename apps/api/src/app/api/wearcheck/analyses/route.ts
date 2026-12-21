import { buildTryOnCacheKey, sha256Hex } from "@/lib/crypto";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  getOrCreateProfile,
  listAnalyses,
  listSuccessfulTryOnsForProfile,
} from "@/lib/store";
import type { TryOnJob } from "@/lib/types";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(request: Request) {
  try {
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const [analyses, tryOns] = await Promise.all([
      listAnalyses(profile.id),
      listSuccessfulTryOnsForProfile(profile.id),
    ]);

    const byAnalysisId = new Map<string, TryOnJob>();
    const byCacheKey = new Map<string, TryOnJob>();
    for (const job of tryOns) {
      if (job.analysisId && !byAnalysisId.has(job.analysisId)) {
        byAnalysisId.set(job.analysisId, job);
      }
      if (!byCacheKey.has(job.cacheKey)) {
        byCacheKey.set(job.cacheKey, job);
      }
    }

    const personHash = profile.basePhotoUrl
      ? profile.basePhotoHash || sha256Hex(profile.basePhotoUrl)
      : null;

    const hydrated = analyses.map((a) => {
      const matched =
        byAnalysisId.get(a.id) ??
        (personHash
          ? byCacheKey.get(buildTryOnCacheKey(personHash, a.garmentHash))
          : undefined) ??
        null;

      return {
        ...a,
        garmentImageUrl: resolvePublicUrl(request, a.garmentImageUrl),
        latestTryOn: matched
          ? {
              ...matched,
              personImageUrl: resolvePublicUrl(request, matched.personImageUrl),
              garmentImageUrl: resolvePublicUrl(request, matched.garmentImageUrl),
              resultUrl: matched.resultUrl
                ? resolvePublicUrl(request, matched.resultUrl)
                : null,
            }
          : null,
      };
    });

    const skipped = hydrated.filter((a) => a.verdict === "skip");
    const saved = hydrated.filter((a) => a.verdict === "buy");
    const triedOnCount = hydrated.filter((a) => Boolean(a.latestTryOn)).length;
    const moneySavedUsd = Number(
      skipped.reduce((sum, item) => sum + (item.priceUsd ?? 0), 0).toFixed(2),
    );

    return jsonOk({
      analyses: hydrated,
      summary: {
        totalCount: hydrated.length,
        savedCount: saved.length,
        skippedCount: skipped.length,
        triedOnCount,
        moneySavedUsd,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list analyses";
    return jsonError(message, 500, "ANALYSES_LIST_FAILED");
  }
}
