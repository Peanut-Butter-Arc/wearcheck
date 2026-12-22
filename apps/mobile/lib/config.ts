import AsyncStorage from "@react-native-async-storage/async-storage";

const DEFAULT_PRODUCTION_API_URL = "https://wearcheck-api.vercel.app";
const STORAGE_KEY_API_URL = "wearcheck:api_url";
const STORAGE_KEY_DEVICE_KEY = "wearcheck:device_key";
const STORAGE_KEY_PERSONAL_DEVICE_KEY = "wearcheck:personal_device_key";
const STORAGE_KEY_ONBOARDING_SEEN = "wearcheck:onboarding_seen_v1";

let runtimeApiBaseUrl =
  process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
  DEFAULT_PRODUCTION_API_URL;

let runtimeDeviceKey = "demo-alex";
let runtimePersonalDeviceKey: string | null = null;
let onboardingSeenCache = false;
let hydrated = false;

export async function hydrateRuntimeConfig(): Promise<void> {
  if (hydrated) return;
  try {
    const [savedUrl, savedDevice, savedPersonal, savedOnboarding] =
      await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY_API_URL),
        AsyncStorage.getItem(STORAGE_KEY_DEVICE_KEY),
        AsyncStorage.getItem(STORAGE_KEY_PERSONAL_DEVICE_KEY),
        AsyncStorage.getItem(STORAGE_KEY_ONBOARDING_SEEN),
      ]);
    if (savedUrl && savedUrl.trim()) {
      runtimeApiBaseUrl = savedUrl.trim().replace(/\/$/, "");
    }
    if (savedDevice && savedDevice.trim()) {
      runtimeDeviceKey = savedDevice.trim();
    }
    if (savedPersonal && savedPersonal.trim() && savedPersonal.trim() !== "demo-alex") {
      runtimePersonalDeviceKey = savedPersonal.trim();
    }
    onboardingSeenCache = savedOnboarding === "1";
  } catch (err) {
    console.warn("Failed to hydrate WearCheck config:", err);
  } finally {
    hydrated = true;
  }
}

export function getApiBaseUrl(): string {
  return runtimeApiBaseUrl;
}

export function setApiBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/$/, "");
  if (cleaned) {
    runtimeApiBaseUrl = cleaned;
    void AsyncStorage.setItem(STORAGE_KEY_API_URL, cleaned);
  }
  return runtimeApiBaseUrl;
}

export function getDeviceKey(): string {
  return runtimeDeviceKey;
}

export function getPersonalDeviceKey(): string | null {
  return runtimePersonalDeviceKey;
}

export function isUsingDemoProfile(): boolean {
  return runtimeDeviceKey === "demo-alex";
}

export function setDeviceKey(key: string): string {
  const cleaned = key.trim();
  if (cleaned) {
    runtimeDeviceKey = cleaned;
    void AsyncStorage.setItem(STORAGE_KEY_DEVICE_KEY, cleaned);
    if (cleaned !== "demo-alex") {
      runtimePersonalDeviceKey = cleaned;
      void AsyncStorage.setItem(STORAGE_KEY_PERSONAL_DEVICE_KEY, cleaned);
    }
  }
  return runtimeDeviceKey;
}

export function activateOrCreatePersonalDeviceKey(): string {
  const next = runtimePersonalDeviceKey || `android-user-${Date.now()}`;
  return setDeviceKey(next);
}

export function createFreshPersonalDeviceKey(): string {
  const next = `android-user-${Date.now()}`;
  return setDeviceKey(next);
}

export function hasSeenOnboarding(): boolean {
  return onboardingSeenCache;
}

export async function markOnboardingSeen(): Promise<void> {
  onboardingSeenCache = true;
  try {
    await AsyncStorage.setItem(STORAGE_KEY_ONBOARDING_SEEN, "1");
  } catch {
    // Non-fatal
  }
}

export async function resetOnboardingSeen(): Promise<void> {
  onboardingSeenCache = false;
  try {
    await AsyncStorage.removeItem(STORAGE_KEY_ONBOARDING_SEEN);
  } catch {
    // Non-fatal
  }
}

export function resolveApiAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:)/i.test(url)) return url;
  const base = getApiBaseUrl();
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}
