import { getRemainingClothsyCredits } from "@/lib/clothsy";
import { getAppConfig } from "@/lib/env";
import { corsOptions, jsonOk } from "@/lib/http";
import type { HealthStatus } from "@/lib/types";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET() {
  const cfg = getAppConfig();
  const credits =
    cfg.clothsyMode === "live" ? await getRemainingClothsyCredits() : null;

  const status: HealthStatus = {
    ok: true,
    service: "wearcheck-api",
    clothsyMode: cfg.clothsyMode,
    clothsyConfigured: cfg.hasClothsy,
    clothsyCreditsRemaining: credits,
    geminiConfigured: cfg.hasGemini,
    supabaseConfigured: cfg.hasSupabase,
    storageDriver: cfg.hasSupabase ? "supabase" : "local",
    timestamp: new Date().toISOString(),
  };

  return jsonOk(status);
}
