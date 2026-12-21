import { z } from "zod";
import { decodeImageInput } from "@/lib/crypto";
import { analyzeWardrobeGarment } from "@/lib/gemini";
import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
  resolvePublicUrl,
} from "@/lib/http";
import {
  addWardrobeItem,
  getOrCreateProfile,
  listWardrobeItems,
} from "@/lib/store";
import { uploadImageAsset } from "@/lib/supabase";

const AddClosetItemSchema = z.object({
  imageBase64: z.string().min(20),
  hintTitle: z.string().max(120).optional(),
});

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(request: Request) {
  try {
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const items = await listWardrobeItems(profile.id);

    return jsonOk({
      items: items.map((item) => ({
        ...item,
        imageUrl: resolvePublicUrl(request, item.imageUrl),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load closet";
    return jsonError(message, 500, "CLOSET_LIST_FAILED");
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AddClosetItemSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "Invalid closet item payload.",
        400,
        "INVALID_REQUEST",
        parsed.error.flatten(),
      );
    }

    const decoded = decodeImageInput(parsed.data.imageBase64);
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);

    const objectPath = `${profile.id}/${decoded.hash.slice(0, 14)}.${decoded.extension}`;
    const [uploaded, tagged] = await Promise.all([
      uploadImageAsset({
        bucket: "wardrobe-items",
        objectPath,
        buffer: decoded.buffer,
        mimeType: decoded.mimeType,
      }),
      analyzeWardrobeGarment({
        imageBuffer: decoded.buffer,
        mimeType: decoded.mimeType,
        hintTitle: parsed.data.hintTitle,
      }),
    ]);

    const item = await addWardrobeItem({
      profileId: profile.id,
      title: tagged.title,
      category: tagged.category,
      colors: tagged.colors,
      styleTags: tagged.styleTags,
      season: tagged.season,
      aiSummary: tagged.aiSummary,
      imageUrl: uploaded.url,
      imagePath: uploaded.storagePath,
      imageHash: decoded.hash,
    });

    return jsonOk(
      {
        item: {
          ...item,
          imageUrl: resolvePublicUrl(request, item.imageUrl),
        },
        aiSource: tagged.aiSource,
      },
      201,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add closet item";
    return jsonError(message, 400, "CLOSET_ADD_FAILED");
  }
}
