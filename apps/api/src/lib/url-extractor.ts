import type { ExtractedProduct } from "./types";

const MAX_HTML_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 9000;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  // Block private IPv4 ranges & metadata endpoints
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return true;
    }
  }
  return false;
}

export function assertSafeExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid product or image URL starting with https://");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error("Private or local network URLs are not allowed.");
  }
  return parsed;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
        "i",
      ),
      new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
        "i",
      ),
    ];
    for (const re of patterns) {
      const m = re.exec(html);
      if (m?.[1]) return decodeHtmlEntities(m[1]);
    }
  }
  return null;
}

function extractJsonLdProduct(html: string): {
  title?: string;
  image?: string;
  price?: number;
} {
  const scriptRegex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown;
      const candidates = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" && parsed !== null && "@graph" in parsed
          ? (parsed as { "@graph": unknown[] })["@graph"]
          : [parsed];

      for (const node of candidates) {
        if (!node || typeof node !== "object") continue;
        const rec = node as Record<string, unknown>;
        const nodeType = String(rec["@type"] ?? "").toLowerCase();
        if (!nodeType.includes("product")) continue;

        const title = typeof rec.name === "string" ? rec.name.trim() : undefined;
        let image: string | undefined;
        if (typeof rec.image === "string") image = rec.image;
        else if (Array.isArray(rec.image) && typeof rec.image[0] === "string")
          image = rec.image[0];
        else if (
          rec.image &&
          typeof rec.image === "object" &&
          "url" in rec.image &&
          typeof (rec.image as { url?: unknown }).url === "string"
        ) {
          image = (rec.image as { url: string }).url;
        }

        let price: number | undefined;
        const offers = Array.isArray(rec.offers) ? rec.offers[0] : rec.offers;
        if (offers && typeof offers === "object") {
          const offerRec = offers as Record<string, unknown>;
          const rawPrice = offerRec.price ?? offerRec.lowPrice;
          if (rawPrice != null) {
            const num = Number(String(rawPrice).replace(/[^0-9.]/g, ""));
            if (Number.isFinite(num) && num > 0 && num < 50000) price = num;
          }
        }

        return { title, image, price };
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return {};
}

export async function extractProductFromUrl(
  rawUrl: string,
): Promise<ExtractedProduct> {
  const safeUrl = assertSafeExternalUrl(rawUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
        Accept: "text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8",
      },
    });

    if (!res.ok) {
      throw new Error(
        `Could not read this link (HTTP ${res.status}). Some stores block automated fetching — try uploading a screenshot instead.`,
      );
    }

    const finalUrl = assertSafeExternalUrl(res.url || safeUrl.toString());
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const siteName = finalUrl.hostname.replace(/^www\./, "");

    // Direct image URL (e.g. CDN product photo)
    if (contentType.startsWith("image/")) {
      const slug = finalUrl.pathname.split("/").pop()?.replace(/\.[^.]+$/, "") || "Imported Garment";
      const cleanTitle = slug.replace(/[-_]+/g, " ").trim() || "Imported Garment";
      return {
        sourceUrl: finalUrl.toString(),
        imageUrl: finalUrl.toString(),
        title: cleanTitle.slice(0, 100),
        priceUsd: null,
        siteName,
      };
    }

    const rawBytes = await res.arrayBuffer();
    const html = Buffer.from(rawBytes.slice(0, MAX_HTML_BYTES)).toString("utf8");

    const jsonLd = extractJsonLdProduct(html);
    const metaImage =
      jsonLd.image ||
      extractMetaContent(html, [
        "og:image:secure_url",
        "og:image",
        "twitter:image",
        "twitter:image:src",
      ]);

    if (!metaImage) {
      throw new Error(
        "No product image metadata found on this page. Take a quick screenshot or paste a direct image URL instead.",
      );
    }

    const resolvedImageUrl = assertSafeExternalUrl(
      new URL(metaImage, finalUrl).toString(),
    ).toString();

    const titleTagMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
    const rawTitle =
      jsonLd.title ||
      extractMetaContent(html, ["og:title", "twitter:title"]) ||
      (titleTagMatch?.[1] ? decodeHtmlEntities(titleTagMatch[1]) : "") ||
      "Imported Garment";

    const cleanTitle = rawTitle.split(/\s[|\-–—]\s/)[0].trim().slice(0, 110);

    let priceUsd: number | null = jsonLd.price ?? null;
    if (priceUsd == null) {
      const metaPrice = extractMetaContent(html, [
        "product:price:amount",
        "og:price:amount",
      ]);
      if (metaPrice) {
        const parsedPrice = Number(metaPrice.replace(/[^0-9.]/g, ""));
        if (Number.isFinite(parsedPrice) && parsedPrice > 0 && parsedPrice < 50000) {
          priceUsd = parsedPrice;
        }
      }
    }

    const ogSite =
      extractMetaContent(html, ["og:site_name"]) || siteName;

    return {
      sourceUrl: finalUrl.toString(),
      imageUrl: resolvedImageUrl,
      title: cleanTitle || "Imported Garment",
      priceUsd,
      siteName: ogSite,
    };
  } finally {
    clearTimeout(timeout);
  }
}
