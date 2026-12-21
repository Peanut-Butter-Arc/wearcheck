import { z } from "zod";
import { decodeImageInput } from "@/lib/crypto";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import { getOrCreateProfile, updateProfilePhoto } from "@/lib/store";
import { uploadImageAsset } from "@/lib/supabase";

const ProfilePhotoSchema = z.object({
  imageBase64: z.string().min(20),
  isAdultConfirmed: z.boolean(),
  consentAccepted: z.boolean(),
  displayName: z.string().min(1).max(60).optional(),
});

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ProfilePhotoSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid profile photo payload.", 400, "INVALID_REQUEST", parsed.error.flatten());
    }

    if (!parsed.data.isAdultConfirmed || !parsed.data.consentAccepted) {
      return jsonError(
        "Explicit adult (18+) consent is required before saving a shopper photo.",
        403,
        "CONSENT_REQUIRED",
      );
    }

    const decoded = decodeImageInput(parsed.data.imageBase64);
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);

    const objectPath = `${profile.id}/base-${decoded.hash.slice(0, 12)}.${decoded.extension}`;
    const uploaded = await uploadImageAsset({
      bucket: "person-photos",
      objectPath,
      buffer: decoded.buffer,
      mimeType: decoded.mimeType,
    });

    const updated = await updateProfilePhoto({
      profileId: profile.id,
      basePhotoUrl: uploaded.url,
      basePhotoPath: uploaded.storagePath,
      basePhotoHash: decoded.hash,
      displayName: parsed.data.displayName,
    });

    return jsonOk({
      profile: {
        ...updated,
        basePhotoUrl: updated.basePhotoUrl
          ? resolvePublicUrl(request, updated.basePhotoUrl)
          : null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save shopper photo";
    return jsonError(message, 400, "PHOTO_UPLOAD_FAILED");
  }
}
