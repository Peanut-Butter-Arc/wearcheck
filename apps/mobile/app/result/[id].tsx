import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BeforeAfterCompare } from "@/components/BeforeAfterCompare";
import { ScoreRing } from "@/components/ScoreRing";
import { formatCategoryLabel, Theme } from "@/constants/theme";
import {
  fetchAnalysisById,
  fetchClosetItems,
  fetchProfile,
  pollTryOnStatus,
  promoteAnalysisToCloset,
  startTryOn,
  updateAnalysisVerdict,
} from "@/lib/api";
import { resolveApiAssetUrl } from "@/lib/config";
import type {
  AnalysisVerdict,
  Profile,
  TryOnJob,
  WardrobeItem,
  WearCheckAnalysis,
} from "@/lib/types";

export default function ResultStudioScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<WearCheckAnalysis | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [closetMap, setClosetMap] = useState<Record<string, WardrobeItem>>({});
  const [tryOnJob, setTryOnJob] = useState<TryOnJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tryOnBusy, setTryOnBusy] = useState(false);
  const [tryOnStepText, setTryOnStepText] = useState("Generating realistic try-on...");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promotedToCloset, setPromotedToCloset] = useState(false);

  const fetchDetails = useCallback(async () => {
    if (!id) return;
    try {
      setLoadError(null);
      const [analysisRes, profRes, closetRes] = await Promise.all([
        fetchAnalysisById(id),
        fetchProfile(),
        fetchClosetItems(),
      ]);
      setAnalysis(analysisRes.analysis);
      setProfile(profRes.profile);

      if (analysisRes.analysis.latestTryOn) {
        setTryOnJob(analysisRes.analysis.latestTryOn);
      }

      const map: Record<string, WardrobeItem> = {};
      let alreadyOwned = false;
      for (const item of closetRes.items) {
        map[item.id] = item;
        if (
          analysisRes.analysis.garmentHash &&
          item.imageHash === analysisRes.analysis.garmentHash
        ) {
          alreadyOwned = true;
        }
      }
      setClosetMap(map);
      setPromotedToCloset(alreadyOwned);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Error loading analysis.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void fetchDetails();
    }, [fetchDetails]),
  );

  const handleRunTryOn = async () => {
    if (!analysis) return;
    if (!profile?.basePhotoUrl || !profile.isAdultConfirmed) {
      Alert.alert(
        "Shopper photo required",
        "Confirm 18+ consent and upload a base photo (or activate the Demo Profile) in Profile first.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Go to Profile", onPress: () => router.push("/(tabs)/profile") },
        ],
      );
      return;
    }

    try {
      setTryOnBusy(true);
      setTryOnStepText("Uploading photos securely...");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const started = await startTryOn({
        analysisId: analysis.id,
        consent: true,
      });

      let currentJob = started.job;
      setTryOnJob(
        started.cacheHit ? { ...currentJob, cacheHit: true } : currentJob,
      );

      if (currentJob.status === "success") {
        setTryOnBusy(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return;
      }

      setTryOnStepText("Clothsy AI is rendering (~15–35s)...");
      let completed = false;
      for (let attempt = 0; attempt < 45; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const polled = await pollTryOnStatus(currentJob.id);
        currentJob = polled.job;
        setTryOnJob(currentJob);

        if (currentJob.status === "success") {
          completed = true;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        }
        if (currentJob.status === "failed") {
          throw new Error(
            currentJob.errorMessage || "Virtual try-on could not complete.",
          );
        }
        if (attempt >= 12) {
          setTryOnStepText("Almost ready — finalizing garment fit...");
        }
      }
      if (!completed) {
        throw new Error(
          "Try-on is taking longer than expected. Tap retry in a moment to fetch the cached result.",
        );
      }
    } catch (err) {
      Alert.alert(
        "Try-On Error",
        err instanceof Error ? err.message : "Could not generate virtual try-on.",
      );
    } finally {
      setTryOnBusy(false);
    }
  };

  const handleVerdict = async (verdict: AnalysisVerdict) => {
    if (!analysis) return;
    // Tapping an already-selected verdict cleanly resets it back to pending
    const nextVerdict: AnalysisVerdict =
      analysis.verdict === verdict ? "pending" : verdict;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const res = await updateAnalysisVerdict(analysis.id, nextVerdict);
      setAnalysis((prev) =>
        prev
          ? { ...res.analysis, latestTryOn: prev.latestTryOn }
          : res.analysis,
      );
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not save decision.",
      );
    }
  };

  const handlePromoteToCloset = async () => {
    if (!analysis) return;
    try {
      setPromoteBusy(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const res = await promoteAnalysisToCloset(analysis.id);
      setPromotedToCloset(true);
      setAnalysis((prev) => (prev ? { ...prev, verdict: "buy" } : prev));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        res.alreadyInCloset ? "Already in Closet" : "Added to Your Closet!",
        `"${res.item.title}" is now part of your digital wardrobe for future WearCheck matches.`,
      );
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not add to closet.",
      );
    } finally {
      setPromoteBusy(false);
    }
  };

  const handleShareVerdict = async () => {
    if (!analysis) return;
    const cpw =
      analysis.costPerWear.costPerWearUsd != null
        ? `$${analysis.costPerWear.costPerWearUsd.toFixed(2)}/wear`
        : `${analysis.costPerWear.estimatedYearWears} wears/yr`;
    const dupLine = analysis.duplicateWarning.hasDuplicate
      ? `Duplicate check: ${analysis.duplicateWarning.similarityPct}% similar to ${analysis.duplicateWarning.matchedItemTitle}.`
      : "Duplicate check: Unique addition to my closet.";

    try {
      await Share.share({
        message: `WearCheck Verdict for "${analysis.garmentTitle}": ${analysis.compatibilityScore}% Closet Match · ${analysis.unlockedOutfitsCount} outfits unlocked · ${cpw}. ${dupLine} Should I get it?`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Theme.ink} />
        <Text style={styles.loadingLabel}>Loading WearCheck Studio...</Text>
      </View>
    );
  }

  if (loadError || !analysis) {
    return (
      <View style={[styles.centered, { padding: 24 }]}>
        <Ionicons name="alert-circle-outline" size={38} color={Theme.crimson} />
        <Text style={styles.loadingLabel}>
          {loadError || "Analysis not found."}
        </Text>
        <Pressable
          style={[styles.tryOnBtn, { paddingHorizontal: 24 }]}
          onPress={() => {
            setLoading(true);
            void fetchDetails();
          }}
        >
          <Text style={styles.tryOnBtnText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const resolvedPersonUrl = resolveApiAssetUrl(profile?.basePhotoUrl);
  const resolvedResultUrl = resolveApiAssetUrl(tryOnJob?.resultUrl);

  const badgeText = tryOnJob?.cacheHit
    ? "Instant cache · 0 credits"
    : tryOnJob?.isMock
      ? "Safe Mock Mode"
      : "Clothsy AI Live Try-On";

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Summary */}
        <View style={styles.headerCard}>
          <Image
            source={{ uri: resolveApiAssetUrl(analysis.garmentImageUrl) ?? undefined }}
            style={styles.garmentThumb}
            contentFit="cover"
          />
          <View style={styles.headerBody}>
            <Text style={styles.catText}>
              {formatCategoryLabel(analysis.garmentCategory).toUpperCase()}
              {analysis.priceUsd != null ? ` · USD ${analysis.priceUsd}` : ""}
            </Text>
            <Text style={styles.garmentTitle}>{analysis.garmentTitle}</Text>
            <Text style={styles.colorsText}>
              {analysis.garmentColors.join(", ")} ·{" "}
              {analysis.garmentStyleTags.slice(0, 2).join(", ")}
            </Text>
          </View>
          <ScoreRing score={analysis.compatibilityScore} />
        </View>

        {/* Action Pills Row: Share + Bought It -> Add to Closet */}
        <View style={styles.quickActionRow}>
          <Pressable style={styles.sharePill} onPress={handleShareVerdict}>
            <Ionicons name="share-social-outline" size={15} color={Theme.ink} />
            <Text style={styles.sharePillText}>Ask a Friend</Text>
          </Pressable>

          <Pressable
            style={[
              styles.promotePill,
              promotedToCloset && styles.promotePillDone,
              promoteBusy && styles.disabledBtn,
            ]}
            onPress={handlePromoteToCloset}
            disabled={promoteBusy || promotedToCloset}
          >
            {promoteBusy ? (
              <ActivityIndicator size="small" color={Theme.emerald} />
            ) : (
              <Ionicons
                name={promotedToCloset ? "checkmark-circle" : "add-circle-outline"}
                size={15}
                color={Theme.emerald}
              />
            )}
            <Text style={styles.promotePillText}>
              {promotedToCloset ? "In My Closet ✓" : "Bought It → Add to Closet"}
            </Text>
          </Pressable>
        </View>

        {/* Stylist Rationale */}
        <View style={styles.stylistCard}>
          <View style={styles.stylistTop}>
            <Ionicons name="sparkles" size={16} color={Theme.ink} />
            <Text style={styles.stylistHeading}>AI Stylist Diagnosis</Text>
          </View>
          <Text style={styles.stylistBody}>{analysis.stylistSummary}</Text>
        </View>

        {/* Try-On Stage */}
        {tryOnJob?.status === "success" && resolvedPersonUrl && resolvedResultUrl ? (
          <BeforeAfterCompare
            beforeUri={resolvedPersonUrl}
            afterUri={resolvedResultUrl}
            badgeText={badgeText}
          />
        ) : (
          <View style={styles.tryOnPromptCard}>
            <View style={styles.tryOnTopRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.tryOnTitle}>Clothsy AI Virtual Try-On</Text>
                <Text style={styles.tryOnSub}>
                  Preview how this piece looks on you before spending a dollar.
                </Text>
              </View>
              {resolvedPersonUrl ? (
                <Image
                  source={{ uri: resolvedPersonUrl }}
                  style={styles.miniPerson}
                  contentFit="cover"
                  contentPosition="top"
                />
              ) : null}
            </View>

            <Pressable
              style={[styles.tryOnBtn, tryOnBusy && styles.disabledBtn]}
              onPress={handleRunTryOn}
              disabled={tryOnBusy}
            >
              {tryOnBusy ? (
                <>
                  <ActivityIndicator size="small" color={Theme.accentText} />
                  <Text style={styles.tryOnBtnText}>{tryOnStepText}</Text>
                </>
              ) : (
                <>
                  <Ionicons name="body-outline" size={18} color={Theme.accentText} />
                  <Text style={styles.tryOnBtnText}>
                    Try it on me (Clothsy AI)
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        )}

        {/* Duplicate Guard + Cost-Per-Wear */}
        <View style={styles.metricsRow}>
          <View
            style={[
              styles.metricCard,
              analysis.duplicateWarning.hasDuplicate
                ? styles.warnCard
                : styles.okCard,
            ]}
          >
            <Text style={styles.metricEyebrow}>DUPLICATE GUARD</Text>
            <Text style={styles.metricHeadline}>
              {analysis.duplicateWarning.hasDuplicate
                ? `${analysis.duplicateWarning.similarityPct}% Similarity`
                : "Unique Piece"}
            </Text>
            <Text style={styles.metricText}>
              {analysis.duplicateWarning.reason}
            </Text>
          </View>

          <View style={styles.metricCard}>
            <Text style={styles.metricEyebrow}>COST PER WEAR</Text>
            <Text style={styles.metricHeadline}>
              {analysis.costPerWear.costPerWearUsd != null
                ? `USD ${analysis.costPerWear.costPerWearUsd.toFixed(2)}`
                : `${analysis.costPerWear.estimatedYearWears} wears/yr`}
            </Text>
            <Text style={styles.metricText}>
              {analysis.costPerWear.verdictLabel} (
              {analysis.costPerWear.estimatedYearWears} wears/yr)
            </Text>
          </View>
        </View>

        {/* Unlocked Outfits with Real Closet Thumbnails */}
        <View style={styles.outfitsSection}>
          <Text style={styles.sectionTitle}>
            Outfits unlocked with your closet ({analysis.unlockedOutfits.length})
          </Text>

          {analysis.unlockedOutfits.map((outfit) => (
            <View key={outfit.id} style={styles.outfitCard}>
              <View style={styles.outfitHeader}>
                <Text style={styles.outfitName}>{outfit.name}</Text>
                <View style={styles.occasionPill}>
                  <Text style={styles.occasionText}>{outfit.occasion}</Text>
                </View>
              </View>

              <Text style={styles.outfitRationale}>{outfit.rationale}</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.outfitThumbsRow}
              >
                <View style={styles.pieceChip}>
                  <Image
                    source={{
                      uri:
                        resolvedResultUrl ??
                        resolveApiAssetUrl(analysis.garmentImageUrl) ??
                        undefined,
                    }}
                    style={styles.pieceImg}
                    contentFit="cover"
                    contentPosition={resolvedResultUrl ? "top" : "center"}
                  />
                  <Text style={styles.pieceLabel} numberOfLines={1}>
                    {resolvedResultUrl ? "On You" : "New"}
                  </Text>
                </View>

                {outfit.matchedItemIds.map((itemId, idx) => {
                  const item = closetMap[itemId];
                  const fallbackTitle = outfit.matchedItemTitles[idx] || "Item";
                  return (
                    <View key={`${outfit.id}-${itemId}`} style={styles.pieceChip}>
                      {item ? (
                        <Image
                          source={{
                            uri: resolveApiAssetUrl(item.imageUrl) ?? undefined,
                          }}
                          style={styles.pieceImg}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={[styles.pieceImg, styles.pieceFallback]}>
                          <Ionicons
                            name="shirt-outline"
                            size={18}
                            color={Theme.inkMuted}
                          />
                        </View>
                      )}
                      <Text style={styles.pieceLabel} numberOfLines={1}>
                        {item?.title ?? fallbackTitle}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Bottom Verdict Bar */}
      <View
        style={[
          styles.verdictBar,
          { paddingBottom: Math.max(14, insets.bottom) },
        ]}
      >
        <Pressable
          style={[
            styles.skipBtn,
            analysis.verdict === "skip" && styles.skipBtnActive,
          ]}
          onPress={() => handleVerdict("skip")}
        >
          <Ionicons
            name="close-circle-outline"
            size={18}
            color={analysis.verdict === "skip" ? Theme.amber : Theme.ink}
          />
          <Text
            style={[
              styles.skipBtnText,
              analysis.verdict === "skip" && { color: Theme.amber },
            ]}
          >
            Skip
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.buyBtn,
            analysis.verdict === "buy" && styles.buyBtnActive,
          ]}
          onPress={() => handleVerdict("buy")}
        >
          <Ionicons
            name="checkmark-circle"
            size={18}
            color={Theme.accentText}
          />
          <Text style={styles.buyBtnText}>
            {analysis.verdict === "buy" ? "Saved to Buy" : "Save to Buy"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bg,
  },
  centered: {
    flex: 1,
    backgroundColor: Theme.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 110,
    gap: 14,
  },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Theme.surface,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  garmentThumb: {
    width: 68,
    height: 82,
    borderRadius: 12,
    backgroundColor: Theme.surfaceAlt,
  },
  headerBody: {
    flex: 1,
    gap: 4,
  },
  catText: {
    fontSize: 10,
    fontWeight: "700",
    color: Theme.inkMuted,
    letterSpacing: 0.5,
  },
  garmentTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
    lineHeight: 21,
  },
  colorsText: {
    fontSize: 12,
    color: Theme.inkSecondary,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  sharePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Theme.surface,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 10,
    borderRadius: 14,
  },
  sharePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: Theme.ink,
  },
  promotePill: {
    flex: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Theme.emeraldBg,
    borderWidth: 1,
    borderColor: Theme.emerald,
    paddingVertical: 10,
    borderRadius: 14,
  },
  promotePillDone: {
    opacity: 0.85,
  },
  promotePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: Theme.emerald,
  },
  stylistCard: {
    backgroundColor: Theme.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 6,
  },
  stylistTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stylistHeading: {
    fontSize: 13,
    fontWeight: "800",
    color: Theme.ink,
  },
  stylistBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Theme.inkSecondary,
  },
  tryOnPromptCard: {
    backgroundColor: Theme.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Theme.ink,
    gap: 14,
  },
  tryOnTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  tryOnTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  tryOnSub: {
    fontSize: 13,
    lineHeight: 18,
    color: Theme.inkSecondary,
  },
  miniPerson: {
    width: 54,
    height: 68,
    borderRadius: 12,
    backgroundColor: Theme.surfaceAlt,
  },
  tryOnBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Theme.ink,
    paddingVertical: 14,
    borderRadius: 14,
  },
  tryOnBtnText: {
    color: Theme.accentText,
    fontSize: 15,
    fontWeight: "700",
  },
  disabledBtn: {
    opacity: 0.7,
  },
  metricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricCard: {
    flex: 1,
    backgroundColor: Theme.surface,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 4,
  },
  warnCard: {
    backgroundColor: Theme.amberBg,
    borderColor: Theme.amber,
  },
  okCard: {
    backgroundColor: Theme.emeraldBg,
    borderColor: Theme.emerald,
  },
  metricEyebrow: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: Theme.inkSecondary,
  },
  metricHeadline: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  metricText: {
    fontSize: 11,
    lineHeight: 16,
    color: Theme.inkSecondary,
  },
  outfitsSection: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  outfitCard: {
    backgroundColor: Theme.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 8,
  },
  outfitHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  outfitName: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.ink,
  },
  occasionPill: {
    backgroundColor: Theme.surfaceAlt,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  occasionText: {
    fontSize: 11,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  outfitRationale: {
    fontSize: 12,
    lineHeight: 17,
    color: Theme.inkSecondary,
  },
  outfitThumbsRow: {
    gap: 10,
    paddingTop: 4,
  },
  pieceChip: {
    width: 72,
    gap: 4,
    alignItems: "center",
  },
  pieceImg: {
    width: 68,
    height: 76,
    borderRadius: 12,
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  pieceFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  pieceLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: Theme.inkSecondary,
    textAlign: "center",
  },
  verdictBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: 10,
    padding: 14,
    backgroundColor: Theme.surface,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  skipBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 13,
    borderRadius: 14,
  },
  skipBtnActive: {
    backgroundColor: Theme.amberBg,
    borderColor: Theme.amber,
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.ink,
  },
  buyBtn: {
    flex: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Theme.ink,
    paddingVertical: 13,
    borderRadius: 14,
  },
  buyBtnActive: {
    backgroundColor: Theme.emerald,
  },
  buyBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.accentText,
  },
});
