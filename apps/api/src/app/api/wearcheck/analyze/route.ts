import { z } from "zod";
import {
  buildTryOnCacheKey,
  decodeImageInput,
  MAX_IMAGE_BYTES,
  sha256Hex,
} from "@/lib/crypto";
import { analyzePurchaseCandidate } from "@/lib/gemini";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  createAnalysis,
  findCachedTryOn,
  getOrCreateProfile,
  listWardrobeItems,
} from "@/lib/store";
import { loadImageBytes, uploadImageAsset } from "@/lib/supabase";
import { extractProductFromUrl } from "@/lib/url-extractor";

const AnalyzeRequestSchema = z
  .object({
    imageBase64: z.string().min(20).optional(),
    sampleUrl: z.string().min(2).optional(),
    productUrl: z.string().min(6).max(2048).optional(),
    priceUsd: z.number().nonnegative().max(50000).nullable().optional(),
    hintTitle: z.string().max(120).optional(),
  })
  .refine(
    (data) => Boolean(data.imageBase64 || data.sampleUrl || data.productUrl),
    {
      message: "Provide imageBase64, sampleUrl, or productUrl.",
    },
  );

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "Invalid WearCheck analysis request.",
        400,
        "INVALID_REQUEST",
        parsed.error.flatten(),
      );
    }

    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const wardrobeItems = await listWardrobeItems(profile.id);

    let buffer: Buffer;
    let mimeType: "image/jpeg" | "image/png";
    let garmentHash: string;
    let garmentImageUrl: string;
    let garmentImagePath: string | null = null;
    let resolvedHintTitle = parsed.data.hintTitle;
    let resolvedPriceUsd = parsed.data.priceUsd ?? null;

    if (parsed.data.imageBase64) {
      const decoded = decodeImageInput(parsed.data.imageBase64);
      buffer = decoded.buffer;
      mimeType = decoded.mimeType;
      garmentHash = decoded.hash;
      const objectPath = `${profile.id}/${decoded.hash.slice(0, 14)}.${decoded.extension}`;
      const uploaded = await uploadImageAsset({
        bucket: "candidate-garments",
        objectPath,
        buffer,
        mimeType,
      });
      garmentImageUrl = uploaded.url;
      garmentImagePath = uploaded.storagePath;
    } else if (parsed.data.productUrl) {
      const extracted = await extractProductFromUrl(parsed.data.productUrl);
      if (!resolvedHintTitle) resolvedHintTitle = extracted.title;
      if (resolvedPriceUsd == null && extracted.priceUsd != null) {
        resolvedPriceUsd = extracted.priceUsd;
      }

      const loaded = await loadImageBytes(extracted.imageUrl);
      if (loaded.buffer.length > MAX_IMAGE_BYTES) {
        throw new Error(
          "Extracted store image exceeds the 4 MB limit. Try taking a screenshot instead.",
        );
      }
      buffer = loaded.buffer;
      mimeType = loaded.mimeType;
      garmentHash = sha256Hex(buffer);

      const ext = mimeType === "image/png" ? "png" : "jpg";
      const uploaded = await uploadImageAsset({
        bucket: "candidate-garments",
        objectPath: `${profile.id}/url-${garmentHash.slice(0, 14)}.${ext}`,
        buffer,
        mimeType,
      });
      garmentImageUrl = uploaded.url;
      garmentImagePath = uploaded.storagePath;
    } else {
      const rawUrl = parsed.data.sampleUrl!;
      const loaded = await loadImageBytes(rawUrl);
      buffer = loaded.buffer;
      mimeType = loaded.mimeType;
      garmentHash = sha256Hex(buffer);
      garmentImageUrl = rawUrl;
    }

    const aiResult = await analyzePurchaseCandidate({
      imageBuffer: buffer,
      mimeType,
      wardrobeItems,
      priceUsd: resolvedPriceUsd,
      hintTitle: resolvedHintTitle,
    });

    const saved = await createAnalysis({
      profileId: profile.id,
      garmentTitle: aiResult.garmentTitle,
      garmentCategory: aiResult.garmentCategory,
      garmentColors: aiResult.garmentColors,
      garmentStyleTags: aiResult.garmentStyleTags,
      garmentImageUrl,
      garmentImagePath,
      garmentHash,
      priceUsd: resolvedPriceUsd,
      compatibilityScore: aiResult.compatibilityScore,
      unlockedOutfitsCount: aiResult.unlockedOutfitsCount,
      unlockedOutfits: aiResult.unlockedOutfits,
      duplicateWarning: aiResult.duplicateWarning,
      costPerWear: aiResult.costPerWear,
      stylistSummary: aiResult.stylistSummary,
      verdict: "pending",
    });

    // Attach cached try-on immediately if one already exists for this person + garment
    let latestTryOn = null;
    if (profile.basePhotoUrl) {
      const personHash = profile.basePhotoHash || sha256Hex(profile.basePhotoUrl);
      const cached = await findCachedTryOn(
        buildTryOnCacheKey(personHash, saved.garmentHash),
      );
      if (cached) {
        latestTryOn = {
          ...cached,
          personImageUrl: resolvePublicUrl(request, cached.personImageUrl),
          garmentImageUrl: resolvePublicUrl(request, cached.garmentImageUrl),
          resultUrl: cached.resultUrl
            ? resolvePublicUrl(request, cached.resultUrl)
            : null,
        };
      }
    }

    return jsonOk(
      {
        analysis: {
          ...saved,
          garmentImageUrl: resolvePublicUrl(request, saved.garmentImageUrl),
          latestTryOn,
        },
        aiSource: aiResult.aiSource,
      },
      201,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyze garment";
    return jsonError(message, 400, "ANALYSIS_FAILED");
  }
}
