import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Theme } from "@/constants/theme";
import { deleteAnalysis, fetchAnalyses } from "@/lib/api";
import { resolveApiAssetUrl } from "@/lib/config";
import type { AnalysisVerdict, WearCheckAnalysis } from "@/lib/types";

const VERDICT_LABEL: Record<AnalysisVerdict, string> = {
  buy: "Saved to Buy",
  skip: "Skipped",
  pending: "Pending",
};

export default function DecisionsScreen() {
  const [analyses, setAnalyses] = useState<WearCheckAnalysis[]>([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    savedCount: 0,
    skippedCount: 0,
    triedOnCount: 0,
    moneySavedUsd: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDecisions = useCallback(async () => {
    try {
      setErrorMsg(null);
      setLoading(true);
      const res = await fetchAnalyses();
      setAnalyses(res.analyses);
      setSummary(res.summary);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load decision history.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDecisions();
    setRefreshing(false);
  }, [loadDecisions]);

  const handleDeleteAnalysis = (item: WearCheckAnalysis) => {
    Alert.alert(
      "Remove evaluation",
      `Delete "${item.garmentTitle}" from Decisions?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteAnalysis(item.id);
              await loadDecisions();
            } catch (err) {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Could not delete item.",
              );
            }
          },
        },
      ],
    );
  };

  useFocusEffect(
    useCallback(() => {
      loadDecisions();
    }, [loadDecisions]),
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Pressable style={styles.retryBtn} onPress={loadDecisions}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {/* Impact KPIs */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, styles.kpiHighlight]}>
          <Text style={styles.kpiValueLight}>
            ${summary.moneySavedUsd.toFixed(0)}
          </Text>
          <Text style={styles.kpiLabelLight}>Impulse Spend Saved</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{summary.savedCount}</Text>
          <Text style={styles.kpiLabel}>Approved</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{summary.triedOnCount}</Text>
          <Text style={styles.kpiLabel}>Tried On</Text>
        </View>
      </View>

      {loading && analyses.length === 0 ? (
        <View style={styles.emptyCard}>
          <ActivityIndicator color={Theme.ink} />
          <Text style={styles.emptySub}>Loading decision history...</Text>
        </View>
      ) : analyses.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="bookmark-outline" size={30} color={Theme.inkMuted} />
          <Text style={styles.emptyTitle}>No evaluations yet</Text>
          <Text style={styles.emptySub}>
            Scan a piece in the WearCheck tab to get your match score and save or skip it.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {analyses.map((item) => {
            const isBuy = item.verdict === "buy";
            const isSkip = item.verdict === "skip";
            const previewUri = resolveApiAssetUrl(
              item.latestTryOn?.resultUrl ?? item.garmentImageUrl,
            );

            return (
              <Pressable
                key={item.id}
                style={styles.card}
                onPress={() => router.push(`/result/${item.id}`)}
              >
                <View style={styles.thumbWrap}>
                  <Image
                    source={{ uri: previewUri ?? undefined }}
                    style={styles.thumb}
                    contentFit="cover"
                    contentPosition="top"
                  />
                  {item.latestTryOn?.resultUrl ? (
                    <View style={styles.tryOnDot}>
                      <Ionicons name="body" size={10} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>

                <View style={styles.body}>
                  <View style={styles.topLine}>
                    <Text style={styles.title} numberOfLines={1}>
                      {item.garmentTitle}
                    </Text>
                    <View
                      style={[
                        styles.verdictPill,
                        isBuy
                          ? styles.pillBuy
                          : isSkip
                            ? styles.pillSkip
                            : styles.pillPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.verdictText,
                          isBuy
                            ? styles.textBuy
                            : isSkip
                              ? styles.textSkip
                              : styles.textPending,
                        ]}
                      >
                        {VERDICT_LABEL[item.verdict]}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.meta}>
                    {item.compatibilityScore}% match · {item.unlockedOutfitsCount} outfits
                    {item.priceUsd != null ? ` · USD ${item.priceUsd}` : ""}
                  </Text>

                  <View style={styles.bottomBadges}>
                    {item.latestTryOn?.resultUrl ? (
                      <View style={styles.triedPill}>
                        <Text style={styles.triedPillText}>Try-On Ready ✓</Text>
                      </View>
                    ) : null}
                    {item.duplicateWarning?.hasDuplicate ? (
                      <Text style={styles.dupHint} numberOfLines={1}>
                        Duplicate: {item.duplicateWarning.matchedItemTitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.cardEndActions}>
                  <Pressable
                    onPress={() => handleDeleteAnalysis(item)}
                    hitSlop={8}
                    style={styles.deleteIconBtn}
                  >
                    <Ionicons name="trash-outline" size={16} color={Theme.inkMuted} />
                  </Pressable>
                  <Ionicons name="chevron-forward" size={18} color={Theme.inkMuted} />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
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
    paddingBottom: 32,
    gap: 16,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: Theme.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 4,
  },
  kpiHighlight: {
    flex: 1.35,
    backgroundColor: Theme.ink,
    borderColor: Theme.ink,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: "800",
    color: Theme.ink,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  kpiValueLight: {
    fontSize: 22,
    fontWeight: "800",
    color: Theme.accentText,
  },
  kpiLabelLight: {
    fontSize: 11,
    fontWeight: "600",
    color: "#CFCBC4",
  },
  emptyCard: {
    backgroundColor: Theme.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: Theme.ink,
  },
  emptySub: {
    fontSize: 13,
    color: Theme.inkSecondary,
    textAlign: "center",
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Theme.surface,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  thumbWrap: {
    position: "relative",
  },
  thumb: {
    width: 60,
    height: 74,
    borderRadius: 12,
    backgroundColor: Theme.surfaceAlt,
  },
  tryOnDot: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Theme.emerald,
    borderWidth: 2,
    borderColor: Theme.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    gap: 4,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: Theme.ink,
  },
  verdictPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillBuy: {
    backgroundColor: Theme.emeraldBg,
  },
  pillSkip: {
    backgroundColor: Theme.amberBg,
  },
  pillPending: {
    backgroundColor: Theme.surfaceAlt,
  },
  verdictText: {
    fontSize: 10,
    fontWeight: "700",
  },
  textBuy: {
    color: Theme.emerald,
  },
  textSkip: {
    color: Theme.amber,
  },
  textPending: {
    color: Theme.inkSecondary,
  },
  meta: {
    fontSize: 12,
    color: Theme.inkSecondary,
  },
  bottomBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 1,
  },
  triedPill: {
    backgroundColor: Theme.emeraldBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  triedPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: Theme.emerald,
  },
  dupHint: {
    flex: 1,
    fontSize: 11,
    fontWeight: "600",
    color: Theme.amber,
  },
  cardEndActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  deleteIconBtn: {
    padding: 4,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: Theme.crimsonBg,
    borderWidth: 1,
    borderColor: Theme.crimson,
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: Theme.crimson,
  },
  retryBtn: {
    backgroundColor: Theme.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  retryBtnText: {
    color: Theme.accentText,
    fontSize: 12,
    fontWeight: "700",
  },
});
