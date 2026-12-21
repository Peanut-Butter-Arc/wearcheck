import { z } from "zod";
import { startVirtualTryOn } from "@/lib/clothsy";
import { buildTryOnCacheKey, sha256Hex } from "@/lib/crypto";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  createTryOnJob,
  findCachedTryOn,
  getAnalysisById,
  getOrCreateProfile,
} from "@/lib/store";

const CreateTryOnSchema = z.object({
  analysisId: z.string().uuid().optional(),
  garmentImageUrl: z.string().min(2).optional(),
  garmentTitle: z.string().min(1).max(120).optional(),
  consent: z.boolean(),
});

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateTryOnSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "Invalid try-on request payload.",
        400,
        "INVALID_REQUEST",
        parsed.error.flatten(),
      );
    }

    if (!parsed.data.consent) {
      return jsonError(
        "Explicit consent is required to start virtual try-on.",
        403,
        "CONSENT_REQUIRED",
      );
    }

    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);

    if (!profile.isAdultConfirmed || !profile.consentAcceptedAt) {
      return jsonError(
        "Please confirm adult consent on your shopper photo first.",
        403,
        "CONSENT_REQUIRED",
      );
    }

    if (!profile.basePhotoUrl) {
      return jsonError(
        "Upload a shopper base photo (or select Demo Profile) before starting a try-on.",
        400,
        "PERSON_PHOTO_MISSING",
      );
    }

    let garmentImageUrl = parsed.data.garmentImageUrl || "";
    let garmentStoragePath: string | null = null;
    let garmentHash = "";
    let garmentTitle = parsed.data.garmentTitle || "Selected garment";
    let analysisId: string | null = null;

    if (parsed.data.analysisId) {
      const analysis = await getAnalysisById(profile.id, parsed.data.analysisId);
      if (!analysis) {
        return jsonError("Analysis not found.", 404, "NOT_FOUND");
      }
      analysisId = analysis.id;
      garmentImageUrl = analysis.garmentImageUrl;
      garmentStoragePath = analysis.garmentImagePath;
      garmentHash = analysis.garmentHash;
      garmentTitle = analysis.garmentTitle;
    }

    if (!garmentImageUrl) {
      return jsonError(
        "Garment image or analysisId is required.",
        400,
        "GARMENT_REQUIRED",
      );
    }

    const personHash = profile.basePhotoHash || sha256Hex(profile.basePhotoUrl);
    if (!garmentHash) {
      garmentHash = sha256Hex(garmentImageUrl);
    }
    const cacheKey = buildTryOnCacheKey(personHash, garmentHash);

    // Deterministic credit-saving cache lookup before calling Clothsy AI
    const cached = await findCachedTryOn(cacheKey);
    if (cached) {
      return jsonOk({
        job: {
          ...cached,
          personImageUrl: resolvePublicUrl(request, cached.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, cached.garmentImageUrl),
          resultUrl: cached.resultUrl
            ? resolvePublicUrl(request, cached.resultUrl)
            : null,
        },
        cacheHit: true,
      });
    }

    const started = await startVirtualTryOn({
      personImageUrl: profile.basePhotoUrl,
      personStoragePath: profile.basePhotoPath,
      garmentImageUrl,
      garmentStoragePath,
      garmentTitle,
      idempotencyKey: cacheKey,
      consentConfirmed: true,
    });

    const job = await createTryOnJob({
      profileId: profile.id,
      analysisId,
      cacheKey,
      clothsyJobId: started.clothsyJobId,
      status: started.status,
      resultUrl: started.resultUrl,
      resultPath: null,
      personImageUrl: profile.basePhotoUrl,
      garmentImageUrl,
      garmentTitle,
      consentConfirmed: true,
      isMock: started.isMock,
      errorMessage: null,
    });

    return jsonOk(
      {
        job: {
          ...job,
          personImageUrl: resolvePublicUrl(request, job.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, job.garmentImageUrl),
          resultUrl: job.resultUrl
            ? resolvePublicUrl(request, job.resultUrl)
            : null,
        },
        cacheHit: false,
      },
      202,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to start virtual try-on";
    return jsonError(message, 400, "TRYON_START_FAILED");
  }
}
