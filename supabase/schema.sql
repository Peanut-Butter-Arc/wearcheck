-- WearCheck Supabase Schema (Postgres + Storage + RLS)
-- HackTheFashion Global'26

create extension if not exists pgcrypto;

-- 1. Profiles (users + preloaded demo profile + explicit consent record)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  device_key text unique not null,
  display_name text not null default 'WearCheck Shopper',
  base_photo_url text,
  base_photo_path text,
  base_photo_hash text,
  is_adult_confirmed boolean not null default false,
  consent_accepted_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Digital Wardrobe Items (auto-tagged via Gemini Vision)
create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null check (category in ('top', 'bottom', 'outerwear', 'dress', 'shoes', 'accessory')),
  colors text[] not null default '{}',
  style_tags text[] not null default '{}',
  season text not null default 'all-season',
  ai_summary text not null default '',
  image_url text not null,
  image_path text,
  image_hash text,
  created_at timestamptz not null default now()
);

-- 3. Pre-Buy WearCheck Analyses (Compatibility Score + Duplicate Warning + Cost-per-Wear)
create table if not exists public.wearcheck_analyses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  garment_title text not null,
  garment_category text not null check (garment_category in ('top', 'bottom', 'outerwear', 'dress', 'shoes', 'accessory')),
  garment_colors text[] not null default '{}',
  garment_style_tags text[] not null default '{}',
  garment_image_url text not null,
  garment_image_path text,
  garment_hash text not null,
  price_usd numeric(10,2),
  compatibility_score integer not null check (compatibility_score >= 0 and compatibility_score <= 100),
  unlocked_outfits_count integer not null default 0,
  unlocked_outfits jsonb not null default '[]'::jsonb,
  duplicate_warning jsonb not null default '{"hasDuplicate": false, "similarityPct": 0, "matchedItemId": null, "matchedItemTitle": null, "reason": ""}'::jsonb,
  cost_per_wear jsonb not null default '{"priceUsd": null, "estimatedYearWears": 0, "costPerWearUsd": null, "verdictLabel": ""}'::jsonb,
  stylist_summary text not null default '',
  verdict text not null default 'pending' check (verdict in ('pending', 'buy', 'skip')),
  created_at timestamptz not null default now()
);

-- 4. Virtual Try-On Jobs (Clothsy AI job tracking + deterministic hash cache)
create table if not exists public.tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  analysis_id uuid references public.wearcheck_analyses(id) on delete set null,
  cache_key text not null,
  clothsy_job_id text,
  status text not null default 'pending' check (status in ('pending', 'processing', 'success', 'failed')),
  result_url text,
  result_path text,
  person_image_url text not null,
  garment_image_url text not null,
  garment_title text not null,
  consent_confirmed boolean not null default false,
  is_mock boolean not null default false,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes for fast queries & try-on cache hits
create index if not exists idx_wardrobe_items_profile_created
  on public.wardrobe_items (profile_id, created_at desc);

create index if not exists idx_wearcheck_analyses_profile_created
  on public.wearcheck_analyses (profile_id, created_at desc);

create index if not exists idx_tryon_jobs_profile_created
  on public.tryon_jobs (profile_id, created_at desc);

create index if not exists idx_tryon_jobs_cache_success
  on public.tryon_jobs (cache_key)
  where status = 'success';

create index if not exists idx_tryon_jobs_analysis_id
  on public.tryon_jobs (analysis_id);

-- Enable Row Level Security on all public tables.
-- All mobile requests authenticate through the server-side Next.js API (service_role),
-- keeping Clothsy, Gemini, and cross-user records strictly protected.
alter table public.profiles enable row level security;
alter table public.wardrobe_items enable row level security;
alter table public.wearcheck_analyses enable row level security;
alter table public.tryon_jobs enable row level security;

create policy "deny_public_access_profiles" on public.profiles
  for all to anon, authenticated using (false) with check (false);

create policy "deny_public_access_wardrobe_items" on public.wardrobe_items
  for all to anon, authenticated using (false) with check (false);

create policy "deny_public_access_wearcheck_analyses" on public.wearcheck_analyses
  for all to anon, authenticated using (false) with check (false);

create policy "deny_public_access_tryon_jobs" on public.tryon_jobs
  for all to anon, authenticated using (false) with check (false);

-- Storage Buckets
-- person-photos is private (accessed via short-lived signed URLs from backend).
-- wardrobe-items, candidate-garments, tryon-results are public-read for fast Expo Image rendering.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('person-photos', 'person-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('wardrobe-items', 'wardrobe-items', true, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('candidate-garments', 'candidate-garments', true, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('tryon-results', 'tryon-results', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
