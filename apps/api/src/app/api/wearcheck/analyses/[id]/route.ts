import { z } from "zod";
import { buildTryOnCacheKey, sha256Hex } from "@/lib/crypto";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  deleteAnalysis,
  findCachedTryOn,
  getAnalysisById,
  getOrCreateProfile,
  listSuccessfulTryOnsForProfile,
  updateAnalysisVerdict,
} from "@/lib/store";

const VerdictPatchSchema = z.object({
  verdict: z.enum(["pending", "buy", "skip"]),
});

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(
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

    const tryOns = await listSuccessfulTryOnsForProfile(profile.id);
    let latest = tryOns.find((j) => j.analysisId === analysis.id) ?? null;

    if (!latest && profile.basePhotoUrl) {
      const personHash = profile.basePhotoHash || sha256Hex(profile.basePhotoUrl);
      latest = await findCachedTryOn(
        buildTryOnCacheKey(personHash, analysis.garmentHash),
      );
    }

    return jsonOk({
      analysis: {
        ...analysis,
        garmentImageUrl: resolvePublicUrl(request, analysis.garmentImageUrl),
        latestTryOn: latest
          ? {
              ...latest,
              personImageUrl: resolvePublicUrl(request, latest.personImageUrl),
              garmentImageUrl: resolvePublicUrl(request, latest.garmentImageUrl),
              resultUrl: latest.resultUrl
                ? resolvePublicUrl(request, latest.resultUrl)
                : null,
            }
          : null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load analysis";
    return jsonError(message, 500, "ANALYSIS_GET_FAILED");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = VerdictPatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "Invalid verdict value.",
        400,
        "INVALID_REQUEST",
        parsed.error.flatten(),
      );
    }

    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const updated = await updateAnalysisVerdict(
      profile.id,
      id,
      parsed.data.verdict,
    );

    if (!updated) {
      return jsonError("Analysis not found.", 404, "NOT_FOUND");
    }

    return jsonOk({
      analysis: {
        ...updated,
        garmentImageUrl: resolvePublicUrl(request, updated.garmentImageUrl),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update verdict";
    return jsonError(message, 500, "VERDICT_UPDATE_FAILED");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const deleted = await deleteAnalysis(profile.id, id);

    if (!deleted) {
      return jsonError("Analysis not found.", 404, "NOT_FOUND");
    }
    return jsonOk({ deleted: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete analysis";
    return jsonError(message, 500, "ANALYSIS_DELETE_FAILED");
  }
}
