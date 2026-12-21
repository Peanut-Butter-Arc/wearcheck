import { Clothsy, friendlyMessage } from "clothsy-ai";
import { getAppConfig } from "./env";
import { loadImageBytes, type StorageBucket } from "./supabase";

export interface StartTryOnInput {
  personImageUrl: string;
  personStoragePath?: string | null;
  garmentImageUrl: string;
  garmentStoragePath?: string | null;
  garmentTitle: string;
  idempotencyKey: string;
  consentConfirmed: boolean;
}

export interface StartTryOnOutput {
  clothsyJobId: string;
  status: "pending" | "success" | "failed";
  resultUrl: string | null;
  isMock: boolean;
}

export interface PollTryOnOutput {
  status: "pending" | "success" | "failed";
  resultUrl: string | null;
  errorMessage: string | null;
}

function getClothsyClient(): Clothsy | null {
  const { clothsyApiKey, clothsyMode } = getAppConfig();
  if (clothsyMode !== "live" || !clothsyApiKey) return null;
  return new Clothsy({ apiKey: clothsyApiKey });
}

export async function getRemainingClothsyCredits(): Promise<number | null> {
  const client = getClothsyClient();
  if (!client) return null;
  try {
    return await client.account.credits();
  } catch {
    return null;
  }
}

export async function startVirtualTryOn(
  input: StartTryOnInput,
): Promise<StartTryOnOutput> {
  if (!input.consentConfirmed) {
    throw new Error("Explicit adult consent is required before running a try-on.");
  }

  const client = getClothsyClient();
  if (!client) {
    // Realistic mock job ID encoded with creation timestamp so GET /api/tryon/[id]
    // simulates pending -> success in ~2 seconds.
    const mockId = `mock_${Date.now()}_${input.idempotencyKey.slice(0, 12)}`;
    return {
      clothsyJobId: mockId,
      status: "pending",
      resultUrl: null,
      isMock: true,
    };
  }

  try {
    const personAsset = await loadImageBytes(input.personImageUrl, {
      bucket: "person-photos" as StorageBucket,
      path: input.personStoragePath ?? null,
    });
    const garmentAsset = await loadImageBytes(input.garmentImageUrl, {
      bucket: "candidate-garments" as StorageBucket,
      path: input.garmentStoragePath ?? null,
    });

    // Uploading bytes via clothsy.images.upload works even for private person-photos
    // buckets and local development environments without public URLs.
    const [uploadedPerson, uploadedGarment] = await Promise.all([
      client.images.upload(new Uint8Array(personAsset.buffer), {
        filename: personAsset.mimeType === "image/png" ? "person.png" : "person.jpg",
        contentType: personAsset.mimeType,
      }),
      client.images.upload(new Uint8Array(garmentAsset.buffer), {
        filename: garmentAsset.mimeType === "image/png" ? "garment.png" : "garment.jpg",
        contentType: garmentAsset.mimeType,
      }),
    ]);

    const safeIdempotency = input.idempotencyKey
      .replace(/[^A-Za-z0-9_-]/g, "")
      .slice(0, 64);

    const created = await client.tryons.create({
      person: { imageId: uploadedPerson.id },
      garment: { imageId: uploadedGarment.id },
      title: input.garmentTitle.slice(0, 120),
      consent: true,
      idempotencyKey: safeIdempotency.length >= 8 ? safeIdempotency : undefined,
    });

    return {
      clothsyJobId: created.id,
      status: created.status,
      resultUrl: null,
      isMock: false,
    };
  } catch (error) {
    throw new Error(friendlyMessage(error));
  }
}

export async function pollVirtualTryOn(params: {
  clothsyJobId: string;
  isMock: boolean;
  mockCreatedAtIso: string;
  mockFallbackResultUrl: string;
}): Promise<PollTryOnOutput> {
  if (params.isMock || params.clothsyJobId.startsWith("mock_")) {
    const elapsedMs = Date.now() - new Date(params.mockCreatedAtIso).getTime();
    if (elapsedMs < 1800) {
      return {
        status: "pending",
        resultUrl: null,
        errorMessage: null,
      };
    }
    return {
      status: "success",
      resultUrl: params.mockFallbackResultUrl,
      errorMessage: null,
    };
  }

  const client = getClothsyClient();
  if (!client) {
    return {
      status: "failed",
      resultUrl: null,
      errorMessage: "CLOTHSY_API_KEY is not configured in live mode.",
    };
  }

  try {
    const result = await client.tryons.retrieve(params.clothsyJobId);
    return {
      status: result.status,
      resultUrl: result.resultUrl,
      errorMessage: result.status === "failed" ? result.message || "Try-on failed" : null,
    };
  } catch (error) {
    throw new Error(friendlyMessage(error));
  }
}
