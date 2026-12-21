"use client";

import { useEffect, useState } from "react";
import type { HealthStatus } from "@/lib/types";

export default function Home() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthStatus) => setHealth(data))
      .catch(() => setError("Could not reach /api/health"));
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-6 py-12">
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-800 pb-6">
          <div>
            <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              HackTheFashion Global&apos;26 · Styling &amp; Wardrobe
            </span>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">
              WearCheck Backend API
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-400">
              Secure server-side orchestration for Gemini Vision wardrobe matching,
              deterministic Supabase caching, and Clothsy AI virtual try-ons for the
              Android mobile app.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-800 bg-stone-900/70 px-4 py-3 text-right">
            <div className="text-xs text-stone-400">Clothsy Mode</div>
            <div className="mt-0.5 text-sm font-semibold text-white">
              {health
                ? health.clothsyMode === "live"
                  ? "LIVE API"
                  : "MOCK SAFE MODE"
                : "Checking..."}
            </div>
          </div>
        </div>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatusCard
            label="Backend API"
            value={health?.ok ? "Operational" : error ? "Error" : "Loading..."}
            ok={Boolean(health?.ok)}
          />
          <StatusCard
            label="Gemini Vision"
            value={
              health
                ? health.geminiConfigured
                  ? "Connected"
                  : "Local fallback"
                : "..."
            }
            ok={Boolean(health?.geminiConfigured)}
          />
          <StatusCard
            label="Clothsy AI"
            value={
              health
                ? health.clothsyMode === "live"
                  ? `Live (${health.clothsyCreditsRemaining ?? "?"} credits)`
                  : "Mock Mode"
                : "..."
            }
            ok={health?.clothsyMode === "live"}
          />
          <StatusCard
            label="Persistence"
            value={
              health
                ? health.supabaseConfigured
                  ? "Supabase Cloud"
                  : "Local JSON / Tmp"
                : "..."
            }
            ok={Boolean(health?.supabaseConfigured)}
          />
        </section>

        <section className="rounded-2xl border border-stone-800 bg-stone-900/50 p-6">
          <h2 className="text-base font-medium text-white">
            Available Endpoints
          </h2>
          <div className="mt-4 grid gap-2 font-mono text-xs text-stone-300 sm:grid-cols-2">
            <div>GET /api/health</div>
            <div>POST /api/demo/seed</div>
            <div>GET /api/profile &amp; POST /api/profile/photo</div>
            <div>GET, POST /api/closet/items &amp; GET /api/closet/dna</div>
            <div>POST /api/wearcheck/extract-url</div>
            <div>POST /api/wearcheck/analyze</div>
            <div>GET /api/wearcheck/analyses &amp; PATCH /[id]</div>
            <div>POST /api/wearcheck/analyses/[id]/promote</div>
            <div>POST /api/tryon &amp; GET /api/tryon/[id]</div>
          </div>
        </section>
      </div>

      <footer className="mt-12 border-t border-stone-900 pt-6 text-xs text-stone-500">
        WearCheck · API keys remain strictly server-side and are never shipped in the Android app.
      </footer>
    </main>
  );
}

function StatusCard({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-2xl border border-stone-800 bg-stone-900/60 p-4">
      <div className="text-xs text-stone-400">{label}</div>
      <div className="mt-2 flex items-center gap-2 text-sm font-medium text-white">
        <span
          className={`h-2 w-2 rounded-full ${
            ok ? "bg-emerald-400" : "bg-amber-400"
          }`}
        />
        {value}
      </div>
    </div>
  );
}
