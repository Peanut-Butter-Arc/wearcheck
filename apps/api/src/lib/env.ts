export interface AppConfig {
  geminiApiKey: string | null;
  clothsyApiKey: string | null;
  clothsyMode: "live" | "mock";
  supabaseUrl: string | null;
  supabaseServiceRoleKey: string | null;
  hasSupabase: boolean;
  hasGemini: boolean;
  hasClothsy: boolean;
  publicAppUrl: string;
}

export function getAppConfig(): AppConfig {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const clothsyApiKey = process.env.CLOTHSY_API_KEY?.trim() || null;
  const requestedMode = (process.env.CLOTHSY_MODE?.trim().toLowerCase() || "mock");
  const clothsyMode: "live" | "mock" =
    requestedMode === "live" && clothsyApiKey ? "live" : "mock";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  // Guard against accidentally pasting a REST URL instead of a JWT (eyJ...) or secret key (sb_secret_...)
  const supabaseServiceRoleKey =
    rawServiceKey && !/^https?:\/\//i.test(rawServiceKey)
      ? rawServiceKey
      : null;

  const publicAppUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

  return {
    geminiApiKey,
    clothsyApiKey,
    clothsyMode,
    supabaseUrl,
    supabaseServiceRoleKey,
    hasSupabase: Boolean(supabaseUrl && supabaseServiceRoleKey),
    hasGemini: Boolean(geminiApiKey),
    hasClothsy: Boolean(clothsyApiKey),
    publicAppUrl,
  };
}
