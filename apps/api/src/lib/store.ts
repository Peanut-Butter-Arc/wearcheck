import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildDemoSeedPayload, DEMO_DEVICE_KEY } from "./demo-data";
import { getSupabaseAdmin, resolvePersonPhotoUrl } from "./supabase";
import type {
  AnalysisVerdict,
  Profile,
  TryOnJob,
  WardrobeItem,
  WearCheckAnalysis,
} from "./types";

interface LocalDbState {
  profiles: Profile[];
  wardrobeItems: WardrobeItem[];
  analyses: WearCheckAnalysis[];
  tryOnJobs: TryOnJob[];
}

const DEMO_PROFILE_ID = "00000000-0000-4000-8000-000000000001";

function getLocalDbPath(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "wearcheck-local-db.json");
  }
  return path.join(process.cwd(), ".wearcheck-local-db.json");
}

function buildSeededLocalState(existing?: LocalDbState): LocalDbState {
  const now = new Date().toISOString();
  const seed = buildDemoSeedPayload(DEMO_PROFILE_ID);
  const demoProfile: Profile = {
    id: DEMO_PROFILE_ID,
    deviceKey: DEMO_DEVICE_KEY,
    displayName: seed.profilePatch.displayName ?? "Alex (Demo)",
    basePhotoUrl: seed.profilePatch.basePhotoUrl ?? null,
    basePhotoPath: seed.profilePatch.basePhotoPath ?? null,
    basePhotoHash: seed.profilePatch.basePhotoHash ?? null,
    isAdultConfirmed: true,
    consentAcceptedAt: seed.profilePatch.consentAcceptedAt ?? now,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  return {
    profiles: [
      ...(existing?.profiles.filter((p) => p.deviceKey !== DEMO_DEVICE_KEY) ?? []),
      demoProfile,
    ],
    wardrobeItems: [
      ...(existing?.wardrobeItems.filter((i) => i.profileId !== DEMO_PROFILE_ID) ?? []),
      ...seed.wardrobeItems.map((i) => ({ ...i, createdAt: now })),
    ],
    analyses: [
      ...(existing?.analyses.filter((a) => a.profileId !== DEMO_PROFILE_ID) ?? []),
      ...seed.analyses.map((a) => ({ ...a, createdAt: now })),
    ],
    tryOnJobs: [
      ...(existing?.tryOnJobs.filter((j) => j.profileId !== DEMO_PROFILE_ID) ?? []),
      ...seed.tryOnJobs.map((j) => ({ ...j, createdAt: now, updatedAt: now })),
    ],
  };
}

async function readLocalDb(): Promise<LocalDbState> {
  try {
    const raw = await readFile(getLocalDbPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    const state: LocalDbState = {
      profiles: parsed.profiles ?? [],
      wardrobeItems: parsed.wardrobeItems ?? [],
      analyses: parsed.analyses ?? [],
      tryOnJobs: parsed.tryOnJobs ?? [],
    };
    if (!state.profiles.some((p) => p.deviceKey === DEMO_DEVICE_KEY)) {
      const seeded = buildSeededLocalState(state);
      await writeLocalDb(seeded);
      return seeded;
    }
    return state;
  } catch {
    const seeded = buildSeededLocalState();
    await writeLocalDb(seeded);
    return seeded;
  }
}

async function writeLocalDb(state: LocalDbState): Promise<void> {
  await writeFile(getLocalDbPath(), JSON.stringify(state, null, 2), "utf8");
}

function mapProfileRow(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    deviceKey: String(row.device_key),
    displayName: String(row.display_name ?? "WearCheck Shopper"),
    basePhotoUrl: (row.base_photo_url as string | null) ?? null,
    basePhotoPath: (row.base_photo_path as string | null) ?? null,
    basePhotoHash: (row.base_photo_hash as string | null) ?? null,
    isAdultConfirmed: Boolean(row.is_adult_confirmed),
    consentAcceptedAt: (row.consent_accepted_at as string | null) ?? null,
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapWardrobeRow(row: Record<string, unknown>): WardrobeItem {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    title: String(row.title),
    category: row.category as WardrobeItem["category"],
    colors: (row.colors as string[]) ?? [],
    styleTags: (row.style_tags as string[]) ?? [],
    season: String(row.season ?? "All-season"),
    aiSummary: String(row.ai_summary ?? ""),
    imageUrl: String(row.image_url),
    imagePath: (row.image_path as string | null) ?? null,
    imageHash: (row.image_hash as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function mapAnalysisRow(row: Record<string, unknown>): WearCheckAnalysis {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    garmentTitle: String(row.garment_title),
    garmentCategory: row.garment_category as WearCheckAnalysis["garmentCategory"],
    garmentColors: (row.garment_colors as string[]) ?? [],
    garmentStyleTags: (row.garment_style_tags as string[]) ?? [],
    garmentImageUrl: String(row.garment_image_url),
    garmentImagePath: (row.garment_image_path as string | null) ?? null,
    garmentHash: String(row.garment_hash),
    priceUsd: row.price_usd != null ? Number(row.price_usd) : null,
    compatibilityScore: Number(row.compatibility_score ?? 0),
    unlockedOutfitsCount: Number(row.unlocked_outfits_count ?? 0),
    unlockedOutfits: (row.unlocked_outfits as WearCheckAnalysis["unlockedOutfits"]) ?? [],
    duplicateWarning: row.duplicate_warning as WearCheckAnalysis["duplicateWarning"],
    costPerWear: row.cost_per_wear as WearCheckAnalysis["costPerWear"],
    stylistSummary: String(row.stylist_summary ?? ""),
    verdict: (row.verdict as AnalysisVerdict) ?? "pending",
    createdAt: String(row.created_at),
  };
}

function mapTryOnRow(row: Record<string, unknown>): TryOnJob {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    analysisId: (row.analysis_id as string | null) ?? null,
    cacheKey: String(row.cache_key),
    clothsyJobId: (row.clothsy_job_id as string | null) ?? null,
    status: row.status as TryOnJob["status"],
    resultUrl: (row.result_url as string | null) ?? null,
    resultPath: (row.result_path as string | null) ?? null,
    personImageUrl: String(row.person_image_url),
    garmentImageUrl: String(row.garment_image_url),
    garmentTitle: String(row.garment_title),
    consentConfirmed: Boolean(row.consent_confirmed),
    isMock: Boolean(row.is_mock),
    errorMessage: (row.error_message as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function getOrCreateProfile(deviceKey: string): Promise<Profile> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data: existing, error: fetchErr } = await admin
      .from("profiles")
      .select("*")
      .eq("device_key", deviceKey)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (existing) {
      const profile = mapProfileRow(existing);
      profile.basePhotoUrl = await resolvePersonPhotoUrl(
        profile.basePhotoPath,
        profile.basePhotoUrl,
      );
      return profile;
    }

    const { data: inserted, error: insertErr } = await admin
      .from("profiles")
      .insert({
        device_key: deviceKey,
        display_name: deviceKey === DEMO_DEVICE_KEY ? "Alex (Demo)" : "Shopper WearCheck",
        is_demo: deviceKey === DEMO_DEVICE_KEY,
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      throw new Error(insertErr?.message ?? "Failed to create profile");
    }

    const created = mapProfileRow(inserted);
    if (deviceKey === DEMO_DEVICE_KEY) {
      return seedDemoProfile(DEMO_DEVICE_KEY);
    }
    return created;
  }

  const db = await readLocalDb();
  const found = db.profiles.find((p) => p.deviceKey === deviceKey);
  if (found) return found;

  const now = new Date().toISOString();
  const created: Profile = {
    id: randomUUID(),
    deviceKey,
    displayName: deviceKey === DEMO_DEVICE_KEY ? "Alex (Demo)" : "Shopper WearCheck",
    basePhotoUrl: null,
    basePhotoPath: null,
    basePhotoHash: null,
    isAdultConfirmed: false,
    consentAcceptedAt: null,
    isDemo: deviceKey === DEMO_DEVICE_KEY,
    createdAt: now,
    updatedAt: now,
  };
  db.profiles.push(created);
  await writeLocalDb(db);

  if (deviceKey === DEMO_DEVICE_KEY) {
    return seedDemoProfile(DEMO_DEVICE_KEY);
  }
  return created;
}

export async function updateProfilePhoto(params: {
  profileId: string;
  basePhotoUrl: string;
  basePhotoPath: string | null;
  basePhotoHash: string;
  displayName?: string;
}): Promise<Profile> {
  const now = new Date().toISOString();
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("profiles")
      .update({
        base_photo_url: params.basePhotoUrl,
        base_photo_path: params.basePhotoPath,
        base_photo_hash: params.basePhotoHash,
        is_adult_confirmed: true,
        consent_accepted_at: now,
        ...(params.displayName ? { display_name: params.displayName } : {}),
        updated_at: now,
      })
      .eq("id", params.profileId)
      .select("*")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to update profile");
    return mapProfileRow(data);
  }

  const db = await readLocalDb();
  const idx = db.profiles.findIndex((p) => p.id === params.profileId);
  if (idx === -1) throw new Error("Profile not found");

  db.profiles[idx] = {
    ...db.profiles[idx],
    basePhotoUrl: params.basePhotoUrl,
    basePhotoPath: params.basePhotoPath,
    basePhotoHash: params.basePhotoHash,
    isAdultConfirmed: true,
    consentAcceptedAt: now,
    ...(params.displayName ? { displayName: params.displayName } : {}),
    updatedAt: now,
  };
  await writeLocalDb(db);
  return db.profiles[idx];
}

export async function updateProfileDisplayName(
  profileId: string,
  displayName: string,
): Promise<Profile | null> {
  const now = new Date().toISOString();
  const cleanName = displayName.trim().slice(0, 80);
  if (!cleanName) return null;

  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("profiles")
      .update({ display_name: cleanName, updated_at: now })
      .eq("id", profileId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfileRow(data) : null;
  }

  const db = await readLocalDb();
  const idx = db.profiles.findIndex((p) => p.id === profileId);
  if (idx === -1) return null;
  db.profiles[idx] = { ...db.profiles[idx], displayName: cleanName, updatedAt: now };
  await writeLocalDb(db);
  return db.profiles[idx];
}

export async function listWardrobeItems(profileId: string): Promise<WardrobeItem[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wardrobe_items")
      .select("*")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapWardrobeRow);
  }

  const db = await readLocalDb();
  return db.wardrobeItems
    .filter((i) => i.profileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addWardrobeItem(
  item: Omit<WardrobeItem, "id" | "createdAt">,
): Promise<WardrobeItem> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wardrobe_items")
      .insert({
        profile_id: item.profileId,
        title: item.title,
        category: item.category,
        colors: item.colors,
        style_tags: item.styleTags,
        season: item.season,
        ai_summary: item.aiSummary,
        image_url: item.imageUrl,
        image_path: item.imagePath,
        image_hash: item.imageHash,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to add item");
    return mapWardrobeRow(data);
  }

  const db = await readLocalDb();
  const created: WardrobeItem = {
    ...item,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  db.wardrobeItems.unshift(created);
  await writeLocalDb(db);
  return created;
}

export async function deleteWardrobeItem(
  profileId: string,
  itemId: string,
): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { error, count } = await admin
      .from("wardrobe_items")
      .delete({ count: "exact" })
      .eq("id", itemId)
      .eq("profile_id", profileId);
    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  const db = await readLocalDb();
  const before = db.wardrobeItems.length;
  db.wardrobeItems = db.wardrobeItems.filter(
    (item) => !(item.id === itemId && item.profileId === profileId),
  );
  if (db.wardrobeItems.length === before) return false;
  await writeLocalDb(db);
  return true;
}

export async function createAnalysis(
  analysis: Omit<WearCheckAnalysis, "id" | "createdAt">,
): Promise<WearCheckAnalysis> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wearcheck_analyses")
      .insert({
        profile_id: analysis.profileId,
        garment_title: analysis.garmentTitle,
        garment_category: analysis.garmentCategory,
        garment_colors: analysis.garmentColors,
        garment_style_tags: analysis.garmentStyleTags,
        garment_image_url: analysis.garmentImageUrl,
        garment_image_path: analysis.garmentImagePath,
        garment_hash: analysis.garmentHash,
        price_usd: analysis.priceUsd,
        compatibility_score: analysis.compatibilityScore,
        unlocked_outfits_count: analysis.unlockedOutfitsCount,
        unlocked_outfits: analysis.unlockedOutfits,
        duplicate_warning: analysis.duplicateWarning,
        cost_per_wear: analysis.costPerWear,
        stylist_summary: analysis.stylistSummary,
        verdict: analysis.verdict,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to create analysis");
    return mapAnalysisRow(data);
  }

  const db = await readLocalDb();
  const created: WearCheckAnalysis = {
    ...analysis,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  db.analyses.unshift(created);
  await writeLocalDb(db);
  return created;
}

export async function listAnalyses(profileId: string): Promise<WearCheckAnalysis[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wearcheck_analyses")
      .select("*")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapAnalysisRow);
  }

  const db = await readLocalDb();
  return db.analyses
    .filter((a) => a.profileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAnalysisById(
  profileId: string,
  analysisId: string,
): Promise<WearCheckAnalysis | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wearcheck_analyses")
      .select("*")
      .eq("id", analysisId)
      .eq("profile_id", profileId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAnalysisRow(data) : null;
  }

  const db = await readLocalDb();
  return (
    db.analyses.find((a) => a.id === analysisId && a.profileId === profileId) ??
    null
  );
}

export async function updateAnalysisVerdict(
  profileId: string,
  analysisId: string,
  verdict: AnalysisVerdict,
): Promise<WearCheckAnalysis | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("wearcheck_analyses")
      .update({ verdict })
      .eq("id", analysisId)
      .eq("profile_id", profileId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAnalysisRow(data) : null;
  }

  const db = await readLocalDb();
  const idx = db.analyses.findIndex(
    (a) => a.id === analysisId && a.profileId === profileId,
  );
  if (idx === -1) return null;
  db.analyses[idx] = { ...db.analyses[idx], verdict };
  await writeLocalDb(db);
  return db.analyses[idx];
}

export async function deleteAnalysis(
  profileId: string,
  analysisId: string,
): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { error, count } = await admin
      .from("wearcheck_analyses")
      .delete({ count: "exact" })
      .eq("id", analysisId)
      .eq("profile_id", profileId);
    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  const db = await readLocalDb();
  const before = db.analyses.length;
  db.analyses = db.analyses.filter(
    (a) => !(a.id === analysisId && a.profileId === profileId),
  );
  if (db.analyses.length === before) return false;
  await writeLocalDb(db);
  return true;
}

export async function findCachedTryOn(cacheKey: string): Promise<TryOnJob | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("tryon_jobs")
      .select("*")
      .eq("cache_key", cacheKey)
      .eq("status", "success")
      .not("result_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { ...mapTryOnRow(data), cacheHit: true } : null;
  }

  const db = await readLocalDb();
  const hit = db.tryOnJobs.find(
    (j) => j.cacheKey === cacheKey && j.status === "success" && Boolean(j.resultUrl),
  );
  return hit ? { ...hit, cacheHit: true } : null;
}

export async function listSuccessfulTryOnsForProfile(
  profileId: string,
): Promise<TryOnJob[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("tryon_jobs")
      .select("*")
      .eq("profile_id", profileId)
      .eq("status", "success")
      .not("result_url", "is", null)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapTryOnRow);
  }

  const db = await readLocalDb();
  return db.tryOnJobs
    .filter(
      (j) =>
        j.profileId === profileId &&
        j.status === "success" &&
        Boolean(j.resultUrl),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createTryOnJob(
  job: Omit<TryOnJob, "id" | "createdAt" | "updatedAt">,
): Promise<TryOnJob> {
  const now = new Date().toISOString();
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("tryon_jobs")
      .insert({
        profile_id: job.profileId,
        analysis_id: job.analysisId,
        cache_key: job.cacheKey,
        clothsy_job_id: job.clothsyJobId,
        status: job.status,
        result_url: job.resultUrl,
        result_path: job.resultPath,
        person_image_url: job.personImageUrl,
        garment_image_url: job.garmentImageUrl,
        garment_title: job.garmentTitle,
        consent_confirmed: job.consentConfirmed,
        is_mock: job.isMock,
        error_message: job.errorMessage,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to create try-on job");
    return mapTryOnRow(data);
  }

  const db = await readLocalDb();
  const created: TryOnJob = {
    ...job,
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  db.tryOnJobs.unshift(created);
  await writeLocalDb(db);
  return created;
}

export async function getTryOnJobById(jobId: string): Promise<TryOnJob | null> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("tryon_jobs")
      .select("*")
      .eq("id", jobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapTryOnRow(data) : null;
  }

  const db = await readLocalDb();
  return db.tryOnJobs.find((j) => j.id === jobId) ?? null;
}

export async function updateTryOnJob(
  jobId: string,
  patch: Partial<
    Pick<TryOnJob, "status" | "resultUrl" | "resultPath" | "errorMessage">
  >,
): Promise<TryOnJob | null> {
  const now = new Date().toISOString();
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from("tryon_jobs")
      .update({
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.resultUrl !== undefined ? { result_url: patch.resultUrl } : {}),
        ...(patch.resultPath !== undefined ? { result_path: patch.resultPath } : {}),
        ...(patch.errorMessage !== undefined ? { error_message: patch.errorMessage } : {}),
        updated_at: now,
      })
      .eq("id", jobId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapTryOnRow(data) : null;
  }

  const db = await readLocalDb();
  const idx = db.tryOnJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;
  db.tryOnJobs[idx] = {
    ...db.tryOnJobs[idx],
    ...patch,
    updatedAt: now,
  };
  await writeLocalDb(db);
  return db.tryOnJobs[idx];
}

export async function seedDemoProfile(
  deviceKey = DEMO_DEVICE_KEY,
): Promise<Profile> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data: existing } = await admin
      .from("profiles")
      .select("*")
      .eq("device_key", deviceKey)
      .maybeSingle();

    let profileId: string;
    if (existing) {
      profileId = String(existing.id);
    } else {
      const { data: created, error } = await admin
        .from("profiles")
        .insert({
          device_key: deviceKey,
          display_name: "Alex (Demo)",
          is_demo: true,
        })
        .select("*")
        .single();
      if (error || !created) throw new Error(error?.message ?? "Failed to create demo profile");
      profileId = String(created.id);
    }

    const seed = buildDemoSeedPayload(profileId);
    const { data: updatedProfile, error: profErr } = await admin
      .from("profiles")
      .update({
        display_name: seed.profilePatch.displayName,
        base_photo_url: seed.profilePatch.basePhotoUrl,
        base_photo_path: seed.profilePatch.basePhotoPath,
        base_photo_hash: seed.profilePatch.basePhotoHash,
        is_adult_confirmed: true,
        consent_accepted_at: seed.profilePatch.consentAcceptedAt,
        is_demo: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profileId)
      .select("*")
      .single();

    if (profErr || !updatedProfile) {
      throw new Error(profErr?.message ?? "Failed to update demo profile");
    }

    await admin.from("tryon_jobs").delete().eq("profile_id", profileId);
    await admin.from("wearcheck_analyses").delete().eq("profile_id", profileId);
    await admin.from("wardrobe_items").delete().eq("profile_id", profileId);

    await admin.from("wardrobe_items").insert(
      seed.wardrobeItems.map((i) => ({
        id: i.id,
        profile_id: profileId,
        title: i.title,
        category: i.category,
        colors: i.colors,
        style_tags: i.styleTags,
        season: i.season,
        ai_summary: i.aiSummary,
        image_url: i.imageUrl,
        image_path: i.imagePath,
        image_hash: i.imageHash,
      })),
    );

    await admin.from("wearcheck_analyses").insert(
      seed.analyses.map((a) => ({
        id: a.id,
        profile_id: profileId,
        garment_title: a.garmentTitle,
        garment_category: a.garmentCategory,
        garment_colors: a.garmentColors,
        garment_style_tags: a.garmentStyleTags,
        garment_image_url: a.garmentImageUrl,
        garment_image_path: a.garmentImagePath,
        garment_hash: a.garmentHash,
        price_usd: a.priceUsd,
        compatibility_score: a.compatibilityScore,
        unlocked_outfits_count: a.unlockedOutfitsCount,
        unlocked_outfits: a.unlockedOutfits,
        duplicate_warning: a.duplicateWarning,
        cost_per_wear: a.costPerWear,
        stylist_summary: a.stylistSummary,
        verdict: a.verdict,
      })),
    );

    await admin.from("tryon_jobs").insert(
      seed.tryOnJobs.map((j) => ({
        id: j.id,
        profile_id: profileId,
        analysis_id: j.analysisId,
        cache_key: j.cacheKey,
        clothsy_job_id: j.clothsyJobId,
        status: j.status,
        result_url: j.resultUrl,
        result_path: j.resultPath,
        person_image_url: j.personImageUrl,
        garment_image_url: j.garmentImageUrl,
        garment_title: j.garmentTitle,
        consent_confirmed: j.consentConfirmed,
        is_mock: j.isMock,
        error_message: j.errorMessage,
      })),
    );

    return mapProfileRow(updatedProfile);
  }

  const db = await readLocalDb();
  const seeded = buildSeededLocalState(db);
  await writeLocalDb(seeded);
  return seeded.profiles.find((p) => p.deviceKey === DEMO_DEVICE_KEY)!;
}
