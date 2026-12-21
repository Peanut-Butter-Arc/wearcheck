import { pollVirtualTryOn } from "@/lib/clothsy";
import {
  corsOptions,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import { getTryOnJobById, updateTryOnJob } from "@/lib/store";
import { persistExternalImageToStorage } from "@/lib/supabase";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const job = await getTryOnJobById(id);
    if (!job) {
      return jsonError("Try-on job not found.", 404, "NOT_FOUND");
    }

    if (job.status === "success" || job.status === "failed") {
      return jsonOk({
        job: {
          ...job,
          personImageUrl: resolvePublicUrl(request, job.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, job.garmentImageUrl),
          resultUrl: job.resultUrl
            ? resolvePublicUrl(request, job.resultUrl)
            : null,
        },
      });
    }

    const polled = await pollVirtualTryOn({
      clothsyJobId: job.clothsyJobId || job.id,
      isMock: job.isMock,
      mockCreatedAtIso: job.createdAt,
      mockFallbackResultUrl: "/demo/alex-tryon-olive.jpg",
    });

    if (polled.status === "pending") {
      return jsonOk({
        job: {
          ...job,
          personImageUrl: resolvePublicUrl(request, job.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, job.garmentImageUrl),
          resultUrl: null,
        },
      });
    }

    if (polled.status === "failed") {
      const updated = await updateTryOnJob(job.id, {
        status: "failed",
        errorMessage: polled.errorMessage || "Try-on failed.",
      });
      return jsonOk({
        job: {
          ...(updated ?? job),
          personImageUrl: resolvePublicUrl(request, job.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, job.garmentImageUrl),
          resultUrl: null,
        },
      });
    }

    // Success! Persist Clothsy's 24h temporary URL into permanent storage so saved
    // looks never expire.
    let finalUrl = polled.resultUrl;
    let finalPath: string | null = null;
    if (!job.isMock && polled.resultUrl) {
      try {
        const persisted = await persistExternalImageToStorage({
          bucket: "tryon-results",
          objectPath: `${job.profileId}/${job.id}.jpg`,
          sourceUrl: polled.resultUrl,
        });
        finalUrl = persisted.url;
        finalPath = persisted.storagePath;
      } catch (persistErr) {
        console.warn("Could not persist Clothsy result to storage:", persistErr);
      }
    }

    const updated = await updateTryOnJob(job.id, {
      status: "success",
      resultUrl: finalUrl,
      resultPath: finalPath,
      errorMessage: null,
    });

    const finalJob = updated ?? { ...job, status: "success" as const, resultUrl: finalUrl };
    return jsonOk({
      job: {
        ...finalJob,
        personImageUrl: resolvePublicUrl(request, finalJob.personImageUrl),
        garmentImageUrl: resolvePublicUrl(request, finalJob.garmentImageUrl),
        resultUrl: finalJob.resultUrl
          ? resolvePublicUrl(request, finalJob.resultUrl)
          : null,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to poll try-on status";
    return jsonError(message, 500, "TRYON_POLL_FAILED");
  }
}
