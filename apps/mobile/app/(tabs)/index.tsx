import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { OnboardingModal } from "@/components/OnboardingModal";
import { ScoreRing } from "@/components/ScoreRing";
import { Theme } from "@/constants/theme";
import {
  analyzeCandidateGarment,
  fetchAnalyses,
  fetchHealth,
  fetchProfile,
  seedDemoProfile,
} from "@/lib/api";
import {
  hasSeenOnboarding,
  markOnboardingSeen,
  resolveApiAssetUrl,
  setDeviceKey,
} from "@/lib/config";
import {
  pickImageFromCamera,
  pickImageFromGallery,
} from "@/lib/image-utils";
import type { HealthStatus, Profile, WearCheckAnalysis } from "@/lib/types";

export default function WearCheckHomeScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<WearCheckAnalysis[]>([]);
  const [closetCount, setClosetCount] = useState(0);
  const [priceInput, setPriceInput] = useState("75");
  const [hintTitle, setHintTitle] = useState("");
  const [productUrlInput, setProductUrlInput] = useState("");
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(() => !hasSeenOnboarding());

  const loadData = useCallback(async () => {
    try {
      setConnectionError(null);
      setShowOnboarding(!hasSeenOnboarding());
      const [profRes, analysesRes, healthRes] = await Promise.all([
        fetchProfile(),
        fetchAnalyses(),
        fetchHealth(),
      ]);
      setProfile(profRes.profile);
      setClosetCount(profRes.stats.wardrobeCount);
      setRecentAnalyses(analysesRes.analyses.slice(0, 3));
      setHealth(healthRes);
    } catch (err) {
      setConnectionError(
        err instanceof Error
          ? err.message
          : "Could not reach WearCheck backend API.",
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const parsePrice = (): number | null => {
    const cleaned = priceInput.replace(/[^0-9.]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const handleChooseDemoOnboarding = async () => {
    await markOnboardingSeen();
    setShowOnboarding(false);
    setDeviceKey("demo-alex");
    await loadData();
  };

  const handleChoosePersonalOnboarding = async () => {
    await markOnboardingSeen();
    setShowOnboarding(false);
    router.push("/(tabs)/profile");
  };

  const handleAnalyzeCaptured = async (source: "camera" | "gallery") => {
    try {
      const picked =
        source === "camera"
          ? await pickImageFromCamera()
          : await pickImageFromGallery();
      if (!picked) return;

      setBusyMessage("Matching garment against your closet...");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const res = await analyzeCandidateGarment({
        imageBase64: picked.base64DataUri,
        priceUsd: parsePrice(),
        hintTitle: hintTitle.trim() || undefined,
      });

      setHintTitle("");
      setBusyMessage(null);
      router.push(`/result/${res.analysis.id}`);
    } catch (err) {
      setBusyMessage(null);
      Alert.alert(
        "Analysis failed",
        err instanceof Error ? err.message : "Please try again.",
      );
    }
  };

  const handleAnalyzeProductUrl = async () => {
    const cleaned = productUrlInput.trim();
    if (!cleaned) {
      Alert.alert(
        "Paste a link",
        "Paste any online store product URL or direct garment image URL.",
      );
      return;
    }

    try {
      setBusyMessage("Importing product photo & analyzing against closet...");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const res = await analyzeCandidateGarment({
        productUrl: cleaned,
        priceUsd: parsePrice(),
        hintTitle: hintTitle.trim() || undefined,
      });

      setProductUrlInput("");
      setHintTitle("");
      setBusyMessage(null);
      router.push(`/result/${res.analysis.id}`);
    } catch (err) {
      setBusyMessage(null);
      Alert.alert(
        "Could not import link",
        err instanceof Error
          ? err.message
          : "Try uploading a screenshot from your gallery instead.",
      );
    }
  };

  const handleQuickSample = async (sample: {
    sampleUrl: string;
    hintTitle: string;
    priceUsd: number;
  }) => {
    try {
      setBusyMessage(`Analyzing "${sample.hintTitle}"...`);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const res = await analyzeCandidateGarment({
        sampleUrl: sample.sampleUrl,
        hintTitle: sample.hintTitle,
        priceUsd: sample.priceUsd,
      });
      setBusyMessage(null);
      router.push(`/result/${res.analysis.id}`);
    } catch (err) {
      setBusyMessage(null);
      Alert.alert(
        "Sample check failed",
        err instanceof Error ? err.message : "Unknown error",
      );
    }
  };

  const handleActivateDemo = async () => {
    try {
      setBusyMessage("Resetting demo profile...");
      setDeviceKey("demo-alex");
      await seedDemoProfile();
      await loadData();
      setBusyMessage(null);
    } catch (err) {
      setBusyMessage(null);
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not reset demo profile.",
      );
    }
  };

  const seededOliveDemo = recentAnalyses.find(
    (a) => a.id === "22222222-2222-4222-8222-222222222201",
  );

  const liveBadgeText =
    health?.clothsyMode === "live"
      ? health.clothsyCreditsRemaining != null
        ? `Clothsy Live · ${health.clothsyCreditsRemaining} cr.`
        : "Clothsy Live"
      : "Safe Mock Mode";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <OnboardingModal
        visible={showOnboarding}
        onChooseDemo={handleChooseDemoOnboarding}
        onChoosePersonal={handleChoosePersonalOnboarding}
      />

      {/* Top Status Strip */}
      <View style={styles.topStrip}>
        <Pressable
          style={styles.profilePill}
          onPress={() => router.push("/(tabs)/profile")}
        >
          {profile?.basePhotoUrl ? (
            <Image
              source={{ uri: resolveApiAssetUrl(profile.basePhotoUrl) ?? undefined }}
              style={styles.avatarThumb}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.avatarThumb, styles.avatarPlaceholder]}>
              <Ionicons name="person" size={14} color={Theme.inkMuted} />
            </View>
          )}
          <View>
            <Text style={styles.profileName}>
              {profile?.displayName ?? "Loading profile..."}
            </Text>
            <Text style={styles.profileSub}>
              {closetCount} items in your closet
            </Text>
          </View>
        </Pressable>

        <View
          style={[
            styles.modeBadge,
            health?.clothsyMode === "live"
              ? styles.modeBadgeLive
              : styles.modeBadgeMock,
          ]}
        >
          <Text
            style={[
              styles.modeBadgeText,
              health?.clothsyMode === "live"
                ? styles.modeBadgeTextLive
                : styles.modeBadgeTextMock,
            ]}
          >
            {liveBadgeText}
          </Text>
        </View>
      </View>

      {connectionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Backend API Unreachable</Text>
          <Text style={styles.errorDesc}>{connectionError}</Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => router.push("/(tabs)/profile")}
          >
            <Text style={styles.retryBtnText}>Configure URL in Profile</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Hero Scan Card */}
      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>BEFORE-YOU-BUY COPILOT</Text>
        <Text style={styles.heroTitle}>Should you buy it?</Text>
        <Text style={styles.heroSubtitle}>
          Snap a piece, upload a screenshot, or paste a store link. Check closet
          outfits, duplicates, cost-per-wear, and try it on with Clothsy AI.
        </Text>

        <View style={styles.inputRow}>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Item name (optional)</Text>
            <TextInput
              value={hintTitle}
              onChangeText={setHintTitle}
              placeholder="e.g. Beige linen overshirt"
              placeholderTextColor={Theme.inkMuted}
              style={styles.textInput}
            />
          </View>
          <View style={styles.priceGroup}>
            <Text style={styles.inputLabel}>Price (USD)</Text>
            <TextInput
              value={priceInput}
              onChangeText={setPriceInput}
              keyboardType="numeric"
              placeholder="68"
              placeholderTextColor={Theme.inkMuted}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.ctaRow}>
          <Pressable
            style={[styles.primaryBtn, Boolean(busyMessage) && styles.disabledBtn]}
            onPress={() => handleAnalyzeCaptured("camera")}
            disabled={Boolean(busyMessage)}
          >
            <Ionicons name="camera" size={18} color={Theme.accentText} />
            <Text style={styles.primaryBtnText}>Camera</Text>
          </Pressable>

          <Pressable
            style={[styles.secondaryBtn, Boolean(busyMessage) && styles.disabledBtn]}
            onPress={() => handleAnalyzeCaptured("gallery")}
            disabled={Boolean(busyMessage)}
          >
            <Ionicons name="images-outline" size={18} color={Theme.ink} />
            <Text style={styles.secondaryBtnText}>Screenshot / Gallery</Text>
          </Pressable>
        </View>

        {/* Paste Store Product Link */}
        <View style={styles.urlImportBox}>
          <Text style={styles.inputLabel}>Or paste a store product / image link</Text>
          <View style={styles.urlRow}>
            <TextInput
              value={productUrlInput}
              onChangeText={setProductUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://store.com/product/..."
              placeholderTextColor={Theme.inkMuted}
              style={[styles.textInput, styles.urlInputField]}
            />
            <Pressable
              style={[styles.urlBtn, Boolean(busyMessage) && styles.disabledBtn]}
              onPress={handleAnalyzeProductUrl}
              disabled={Boolean(busyMessage)}
            >
              <Ionicons name="link" size={16} color={Theme.accentText} />
              <Text style={styles.urlBtnText}>Import</Text>
            </Pressable>
          </View>
        </View>

        {busyMessage ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={Theme.ink} />
            <Text style={styles.loadingText}>{busyMessage}</Text>
          </View>
        ) : null}
      </View>

      {/* Judge Quick Try / Demo Scenarios */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Quick tests (1 tap)</Text>
        <Pressable onPress={handleActivateDemo}>
          <Text style={styles.linkText}>Reset Demo</Text>
        </Pressable>
      </View>

      {seededOliveDemo ? (
        <Pressable
          style={styles.demoSpotlightCard}
          onPress={() => router.push(`/result/${seededOliveDemo.id}`)}
        >
          <Image
            source={{
              uri: resolveApiAssetUrl(seededOliveDemo.garmentImageUrl) ?? undefined,
            }}
            style={styles.sampleThumb}
            contentFit="cover"
          />
          <View style={styles.sampleInfo}>
            <View style={styles.tagPill}>
              <Text style={styles.tagPillText}>PRE-CACHED TRY-ON · 0 CREDITS</Text>
            </View>
            <Text style={styles.sampleTitle}>{seededOliveDemo.garmentTitle}</Text>
            <Text style={styles.sampleMeta}>
              {seededOliveDemo.unlockedOutfitsCount} outfits unlocked · USD{" "}
              {seededOliveDemo.priceUsd ?? 68}
            </Text>
          </View>
          <ScoreRing score={seededOliveDemo.compatibilityScore} label="Match" />
        </Pressable>
      ) : null}

      <Pressable
        style={styles.sampleActionCard}
        onPress={() =>
          handleQuickSample({
            sampleUrl: "/demo/candidate-navy-blazer.jpg",
            hintTitle: "Navy Unstructured Wool Blazer",
            priceUsd: 95,
          })
        }
        disabled={Boolean(busyMessage)}
      >
        <Image
          source={{
            uri: resolveApiAssetUrl("/demo/candidate-navy-blazer.jpg") ?? undefined,
          }}
          style={styles.sampleThumbSmall}
          contentFit="cover"
        />
        <View style={styles.sampleInfo}>
          <Text style={styles.sampleTitle}>
            Analyze Navy Unstructured Blazer ($95)
          </Text>
          <Text style={styles.sampleMeta}>
            Runs live Gemini Vision + Duplicate Guard + Clothsy Try-On
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Theme.inkMuted} />
      </Pressable>

      {/* Recent Scans */}
      {recentAnalyses.length > 0 ? (
        <View style={styles.recentSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent WearChecks</Text>
            <Pressable onPress={() => router.push("/(tabs)/decisions")}>
              <Text style={styles.linkText}>See all</Text>
            </Pressable>
          </View>

          {recentAnalyses.map((item) => (
            <Pressable
              key={item.id}
              style={styles.recentCard}
              onPress={() => router.push(`/result/${item.id}`)}
            >
              <Image
                source={{ uri: resolveApiAssetUrl(item.garmentImageUrl) ?? undefined }}
                style={styles.recentThumb}
                contentFit="cover"
              />
              <View style={styles.recentBody}>
                <Text style={styles.recentTitle} numberOfLines={1}>
                  {item.garmentTitle}
                </Text>
                <Text style={styles.recentMeta}>
                  {item.compatibilityScore}% match · {item.unlockedOutfitsCount}{" "}
                  outfits
                  {item.latestTryOn ? " · Tried On ✓" : ""}
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={Theme.ink} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bg,
  },
  content: {
    padding: 18,
    paddingBottom: 34,
    gap: 16,
  },
  topStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  profilePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Theme.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  avatarThumb: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarPlaceholder: {
    backgroundColor: Theme.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  profileName: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.ink,
  },
  profileSub: {
    fontSize: 11,
    color: Theme.inkMuted,
  },
  modeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  modeBadgeLive: {
    backgroundColor: Theme.emeraldBg,
    borderColor: Theme.emerald,
  },
  modeBadgeMock: {
    backgroundColor: Theme.amberBg,
    borderColor: Theme.amber,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  modeBadgeTextLive: {
    color: Theme.emerald,
  },
  modeBadgeTextMock: {
    color: Theme.amber,
  },
  errorBanner: {
    backgroundColor: Theme.crimsonBg,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.crimson,
    gap: 6,
  },
  errorTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.crimson,
  },
  errorDesc: {
    fontSize: 12,
    color: Theme.ink,
  },
  retryBtn: {
    alignSelf: "flex-start",
    backgroundColor: Theme.ink,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginTop: 4,
  },
  retryBtnText: {
    color: Theme.accentText,
    fontSize: 12,
    fontWeight: "700",
  },
  heroCard: {
    backgroundColor: Theme.surface,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    color: Theme.inkMuted,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: Theme.ink,
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: Theme.inkSecondary,
  },
  inputRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  inputGroup: {
    flex: 2,
    gap: 5,
  },
  priceGroup: {
    flex: 1,
    gap: 5,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  textInput: {
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Theme.ink,
  },
  ctaRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Theme.ink,
    paddingVertical: 14,
    borderRadius: 16,
  },
  primaryBtnText: {
    color: Theme.accentText,
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    flex: 1.35,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 14,
    borderRadius: 16,
  },
  secondaryBtnText: {
    color: Theme.ink,
    fontSize: 14,
    fontWeight: "700",
  },
  urlImportBox: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
    paddingTop: 12,
    marginTop: 2,
  },
  urlRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  urlInputField: {
    flex: 1,
    fontSize: 13,
  },
  urlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Theme.ink,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  urlBtnText: {
    color: Theme.accentText,
    fontSize: 13,
    fontWeight: "700",
  },
  disabledBtn: {
    opacity: 0.6,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Theme.surfaceAlt,
    padding: 12,
    borderRadius: 12,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: "600",
    color: Theme.ink,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  linkText: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.inkSecondary,
  },
  demoSpotlightCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Theme.surface,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Theme.ink,
  },
  sampleThumb: {
    width: 68,
    height: 82,
    borderRadius: 14,
    backgroundColor: Theme.surfaceAlt,
  },
  sampleThumbSmall: {
    width: 56,
    height: 64,
    borderRadius: 12,
    backgroundColor: Theme.surfaceAlt,
  },
  sampleInfo: {
    flex: 1,
    gap: 4,
  },
  tagPill: {
    alignSelf: "flex-start",
    backgroundColor: Theme.emeraldBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagPillText: {
    fontSize: 9,
    fontWeight: "800",
    color: Theme.emerald,
    letterSpacing: 0.4,
  },
  sampleTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.ink,
  },
  sampleMeta: {
    fontSize: 12,
    color: Theme.inkSecondary,
  },
  sampleActionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Theme.surface,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  recentSection: {
    gap: 10,
  },
  recentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Theme.surface,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  recentThumb: {
    width: 48,
    height: 54,
    borderRadius: 10,
    backgroundColor: Theme.surfaceAlt,
  },
  recentBody: {
    flex: 1,
    gap: 2,
  },
  recentTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.ink,
  },
  recentMeta: {
    fontSize: 12,
    color: Theme.inkSecondary,
  },
});
