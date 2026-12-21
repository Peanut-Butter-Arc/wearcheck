import { NextResponse } from "next/server";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Device-Key, Authorization",
};

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: CORS_HEADERS });
}

export function jsonError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      code,
      ...(details !== undefined ? { details } : {}),
    },
    { status, headers: CORS_HEADERS },
  );
}

export function corsOptions(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export function getDeviceKey(request: Request): string {
  const headerKey = request.headers.get("x-device-key")?.trim();
  if (headerKey) return headerKey.slice(0, 128);
  const url = new URL(request.url);
  const queryKey = url.searchParams.get("deviceKey")?.trim();
  if (queryKey) return queryKey.slice(0, 128);
  return "demo-alex";
}

export function resolvePublicUrl(request: Request, relativePath: string): string {
  if (/^(https?:|data:)/i.test(relativePath)) return relativePath;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (host) {
    return `${proto}://${host}${relativePath.startsWith("/") ? "" : "/"}${relativePath}`;
  }
  return relativePath;
}
