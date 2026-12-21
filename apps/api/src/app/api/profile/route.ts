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
  listWardrobeItems,
} from "@/lib/store";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(request: Request) {
  try {
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const [items, analyses] = await Promise.all([
      listWardrobeItems(profile.id),
      listAnalyses(profile.id),
    ]);

    return jsonOk({
      profile: {
        ...profile,
        basePhotoUrl: profile.basePhotoUrl
          ? resolvePublicUrl(request, profile.basePhotoUrl)
          : null,
      },
      stats: {
        wardrobeCount: items.length,
        analysesCount: analyses.length,
        skippedCount: analyses.filter((a) => a.verdict === "skip").length,
        savedBuyCount: analyses.filter((a) => a.verdict === "buy").length,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch profile";
    return jsonError(message, 500, "PROFILE_FETCH_FAILED");
  }
}
