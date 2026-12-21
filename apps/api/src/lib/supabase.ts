import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getAppConfig } from "./env";

export type StorageBucket =
  | "person-photos"
  | "wardrobe-items"
  | "candidate-garments"
  | "tryon-results";

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  const { supabaseUrl, supabaseServiceRoleKey } = getAppConfig();
  if (!supabaseUrl || !supabaseServiceRoleKey) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

function getLocalUploadsDir(): string {
  return path.join(process.cwd(), "public", "uploads");
}

function getPublicDir(): string {
  return path.join(process.cwd(), "public");
}

export async function uploadImageAsset(params: {
  bucket: StorageBucket;
  objectPath: string;
  buffer: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}): Promise<{ url: string; storagePath: string }> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { error } = await admin.storage
      .from(params.bucket)
      .upload(params.objectPath, params.buffer, {
        contentType: params.mimeType,
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    if (params.bucket === "person-photos") {
      const { data: signed, error: signErr } = await admin.storage
        .from(params.bucket)
        .createSignedUrl(params.objectPath, 60 * 60 * 24 * 7);
      if (signErr || !signed?.signedUrl) {
        throw new Error(
          `Supabase signed URL failed: ${signErr?.message ?? "unknown error"}`,
        );
      }
      return { url: signed.signedUrl, storagePath: params.objectPath };
    }

    const { data } = admin.storage
      .from(params.bucket)
      .getPublicUrl(params.objectPath);
    return { url: data.publicUrl, storagePath: params.objectPath };
  }

  // Serverless fallback when Supabase is not configured yet (Vercel /tmp is read-only under public/)
  if (process.env.VERCEL) {
    return {
      url: `data:${params.mimeType};base64,${params.buffer.toString("base64")}`,
      storagePath: `${params.bucket}/${params.objectPath}`,
    };
  }

  // Local disk fallback when Supabase is not configured yet
  const safePath = params.objectPath.replace(/[^a-zA-Z0-9._/-]/g, "_");
  const targetFile = path.join(getLocalUploadsDir(), params.bucket, safePath);
  await mkdir(path.dirname(targetFile), { recursive: true });
  await writeFile(targetFile, params.buffer);

  return {
    url: `/uploads/${params.bucket}/${safePath}`,
    storagePath: `${params.bucket}/${safePath}`,
  };
}

export async function resolvePersonPhotoUrl(
  storagePath: string | null,
  fallbackUrl: string | null,
): Promise<string | null> {
  if (!storagePath) return fallbackUrl;
  const admin = getSupabaseAdmin();
  if (!admin) return fallbackUrl;
  const { data, error } = await admin.storage
    .from("person-photos")
    .createSignedUrl(storagePath, 60 * 60 * 24);
  if (error || !data?.signedUrl) return fallbackUrl;
  return data.signedUrl;
}

/**
 * Loads image bytes either from local `public/` assets or from a remote HTTP(S) URL.
 * Allows Clothsy uploads (`images.upload`) to work seamlessly even from localhost.
 */
export async function loadImageBytes(
  imageUrl: string,
  bucketAndPath?: { bucket: StorageBucket; path: string | null },
): Promise<{ buffer: Buffer; mimeType: "image/jpeg" | "image/png" }> {
  const dataUriMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(
    imageUrl.trim(),
  );
  if (dataUriMatch) {
    const mimeType = dataUriMatch[1].toLowerCase().includes("png")
      ? "image/png"
      : "image/jpeg";
    return {
      buffer: Buffer.from(dataUriMatch[2], "base64"),
      mimeType,
    };
  }

  // Check local `public/` assets first (e.g. /demo/... or /uploads/...)
  if (imageUrl.startsWith("/") || imageUrl.includes("/demo/") || imageUrl.includes("/uploads/")) {
    const pathname = imageUrl.startsWith("/")
      ? imageUrl
      : new URL(imageUrl).pathname;
    const candidate = path.join(getPublicDir(), pathname.replace(/^\/+/, ""));
    try {
      const buffer = await readFile(candidate);
      const mimeType = candidate.toLowerCase().endsWith(".png")
        ? "image/png"
        : "image/jpeg";
      return { buffer, mimeType };
    } catch {
      // Fall through to remote fetch / Supabase download
    }
  }

  const admin = getSupabaseAdmin();
  if (admin && bucketAndPath?.path) {
    const { data, error } = await admin.storage
      .from(bucketAndPath.bucket)
      .download(bucketAndPath.path);
    if (!error && data) {
      const arrayBuf = await data.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const mimeType = data.type === "image/png" ? "image/png" : "image/jpeg";
      return { buffer, mimeType };
    }
  }

  const fetchTargetUrl = imageUrl.startsWith("/")
    ? `${getAppConfig().publicAppUrl}${imageUrl}`
    : imageUrl;

  const response = await fetch(fetchTargetUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch image asset (${response.status})`);
  }
  const contentType = response.headers.get("content-type") || "image/jpeg";
  const mimeType = contentType.includes("png") ? "image/png" : "image/jpeg";
  const arrayBuf = await response.arrayBuffer();
  return { buffer: Buffer.from(arrayBuf), mimeType };
}

export async function persistExternalImageToStorage(params: {
  bucket: StorageBucket;
  objectPath: string;
  sourceUrl: string;
}): Promise<{ url: string; storagePath: string }> {
  const { buffer, mimeType } = await loadImageBytes(params.sourceUrl);
  return uploadImageAsset({
    bucket: params.bucket,
    objectPath: params.objectPath,
    buffer,
    mimeType,
  });
}
