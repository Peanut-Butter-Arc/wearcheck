import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  addWardrobeItem,
  getAnalysisById,
  getOrCreateProfile,
  listWardrobeItems,
  updateAnalysisVerdict,
} from "@/lib/store";

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const analysis = await getAnalysisById(profile.id, id);

    if (!analysis) {
      return jsonError("Analysis not found.", 404, "NOT_FOUND");
    }

    const existing = await listWardrobeItems(profile.id);
    const alreadyOwned = existing.find(
      (item) =>
        (item.imageHash && item.imageHash === analysis.garmentHash) ||
        item.title.toLowerCase() === analysis.garmentTitle.toLowerCase(),
    );

    if (alreadyOwned) {
      await updateAnalysisVerdict(profile.id, analysis.id, "buy");
      return jsonOk({
        item: {
          ...alreadyOwned,
          imageUrl: resolvePublicUrl(request, alreadyOwned.imageUrl),
        },
        alreadyInCloset: true,
      });
    }

    const [created] = await Promise.all([
      addWardrobeItem({
        profileId: profile.id,
        title: analysis.garmentTitle,
        category: analysis.garmentCategory,
        colors:
          analysis.garmentColors.length > 0
            ? analysis.garmentColors
            : ["Neutral"],
        styleTags:
          analysis.garmentStyleTags.length > 0
            ? analysis.garmentStyleTags
            : ["Versatile"],
        season: "All-season",
        aiSummary: analysis.stylistSummary,
        imageUrl: analysis.garmentImageUrl,
        imagePath: analysis.garmentImagePath,
        imageHash: analysis.garmentHash,
      }),
      updateAnalysisVerdict(profile.id, analysis.id, "buy"),
    ]);

    return jsonOk(
      {
        item: {
          ...created,
          imageUrl: resolvePublicUrl(request, created.imageUrl),
        },
        alreadyInCloset: false,
      },
      201,
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to add purchased garment to closet";
    return jsonError(message, 500, "PROMOTE_TO_CLOSET_FAILED");
  }
}
