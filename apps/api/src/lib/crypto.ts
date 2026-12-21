import { createHash } from "node:crypto";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB Clothsy limit

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function buildTryOnCacheKey(personHash: string, garmentHash: string): string {
  return sha256Hex(`${personHash}:${garmentHash}`);
}

export interface DecodedImage {
  buffer: Buffer;
  mimeType: "image/jpeg" | "image/png";
  extension: "jpg" | "png";
  hash: string;
}

/**
 * Accepts either a data URI (`data:image/jpeg;base64,...`) or raw base64 string,
 * validates format and Clothsy's 4 MB max size limit, and normalizes metadata.
 */
export function decodeImageInput(
  imageData: string,
  fallbackMime: "image/jpeg" | "image/png" = "image/jpeg",
): DecodedImage {
  const trimmed = imageData.trim();
  let mimeType: "image/jpeg" | "image/png" = fallbackMime;
  let base64Payload = trimmed;

  const dataUriMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(trimmed);
  if (dataUriMatch) {
    const rawMime = dataUriMatch[1].toLowerCase();
    mimeType = rawMime === "image/png" ? "image/png" : "image/jpeg";
    base64Payload = dataUriMatch[2];
  }

  const buffer = Buffer.from(base64Payload, "base64");
  if (buffer.length === 0) {
    throw new Error("Image payload is empty or invalid base64.");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(
      `Image exceeds the 4 MB limit (${(buffer.length / (1024 * 1024)).toFixed(2)} MB). Please compress before uploading.`,
    );
  }

  return {
    buffer,
    mimeType,
    extension: mimeType === "image/png" ? "png" : "jpg",
    hash: sha256Hex(buffer),
  };
}
