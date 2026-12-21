import { DEMO_DEVICE_KEY } from "@/lib/demo-data";
import { corsOptions, jsonError, jsonOk, resolvePublicUrl } from "@/lib/http";
import {
  listAnalyses,
  listWardrobeItems,
  seedDemoProfile,
} from "@/lib/store";

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const profile = await seedDemoProfile(DEMO_DEVICE_KEY);
    const [wardrobeItems, analyses] = await Promise.all([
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
      wardrobeItems: wardrobeItems.map((item) => ({
        ...item,
        imageUrl: resolvePublicUrl(request, item.imageUrl),
      })),
      analyses: analyses.map((analysis) => ({
        ...analysis,
        garmentImageUrl: resolvePublicUrl(request, analysis.garmentImageUrl),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to seed demo";
    return jsonError(message, 500, "DEMO_SEED_FAILED");
  }
}
