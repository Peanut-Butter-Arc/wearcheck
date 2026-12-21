import { computeClosetDna } from "@/lib/closet-dna";
import { corsOptions, getDeviceKey, jsonError, jsonOk } from "@/lib/http";
import { getOrCreateProfile, listWardrobeItems } from "@/lib/store";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET(request: Request) {
  try {
    const deviceKey = getDeviceKey(request);
    const profile = await getOrCreateProfile(deviceKey);
    const items = await listWardrobeItems(profile.id);
    const dna = computeClosetDna(items);
    return jsonOk({ dna });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to compute closet DNA";
    return jsonError(message, 500, "CLOSET_DNA_FAILED");
  }
}
