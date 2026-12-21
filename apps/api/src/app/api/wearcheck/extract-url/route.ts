import { z } from "zod";
import { corsOptions, jsonError, jsonOk } from "@/lib/http";
import { extractProductFromUrl } from "@/lib/url-extractor";

const ExtractUrlSchema = z.object({
  url: z.string().min(6).max(2048),
});

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ExtractUrlSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please enter a valid URL.", 400, "INVALID_URL");
    }

    const product = await extractProductFromUrl(parsed.data.url);
    return jsonOk({ product });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not extract product from URL.";
    return jsonError(message, 400, "URL_EXTRACT_FAILED");
  }
}
