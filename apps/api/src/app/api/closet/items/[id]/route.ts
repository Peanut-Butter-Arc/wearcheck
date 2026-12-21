import {
  corsOptions,
  getDeviceKey,
  jsonError,
  jsonOk,
} from "@/lib/http";
import { deleteWardrobeItem, getOrCreateProfile } from "@/lib/store";

export async function OPTIONS() {
  return corsOptions();
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const deleted = await deleteWardrobeItem(profile.id, id);

    if (!deleted) {
      return jsonError("Wardrobe item not found.", 404, "NOT_FOUND");
    }
    return jsonOk({ deleted: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete item";
    return jsonError(message, 500, "CLOSET_DELETE_FAILED");
  }
}
