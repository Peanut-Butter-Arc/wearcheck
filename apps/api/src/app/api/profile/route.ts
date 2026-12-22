import { z } from "zod";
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
  updateProfileDisplayName,
} from "@/lib/store";

const ProfilePatchSchema = z.object({
  displayName: z.string().trim().min(1, "Name cannot be empty.").max(80),
});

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

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const parsed = ProfilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message || "Invalid display name.",
        400,
        "INVALID_REQUEST",
      );
    }

    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const updated = await updateProfileDisplayName(profile.id, parsed.data.displayName);
    if (!updated) {
      return jsonError("Profile not found.", 404, "NOT_FOUND");
    }

    return jsonOk({
      profile: {
        ...updated,
        basePhotoUrl: updated.basePhotoUrl
          ? resolvePublicUrl(request, updated.basePhotoUrl)
          : null,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update profile";
    return jsonError(message, 500, "PROFILE_UPDATE_FAILED");
  }
}
