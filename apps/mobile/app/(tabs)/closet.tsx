import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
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
import {
  CATEGORY_LABELS,
  formatCategoryLabel,
  Theme,
} from "@/constants/theme";
import {
  addClosetItem,
  deleteClosetItem,
  fetchClosetDna,
  fetchClosetItems,
} from "@/lib/api";
import { resolveApiAssetUrl } from "@/lib/config";
import {
  pickImageFromCamera,
  pickImageFromGallery,
} from "@/lib/image-utils";
import type { ClosetDna, GarmentCategory, WardrobeItem } from "@/lib/types";

const FILTER_OPTIONS: (GarmentCategory | "all")[] = [
  "all",
  "top",
  "bottom",
  "outerwear",
  "shoes",
  "dress",
  "accessory",
];

export default function ClosetScreen() {
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [dna, setDna] = useState<ClosetDna | null>(null);
  const [filter, setFilter] = useState<GarmentCategory | "all">("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAddedBadge, setLastAddedBadge] = useState<string | null>(null);

  const loadCloset = useCallback(async () => {
    try {
      setErrorMsg(null);
      setLoading(true);
      const [itemsRes, dnaRes] = await Promise.all([
        fetchClosetItems(),
        fetchClosetDna(),
      ]);
      setItems(itemsRes.items);
      setDna(dnaRes.dna);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load your closet.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadCloset();
    setRefreshing(false);
  }, [loadCloset]);

  useFocusEffect(
    useCallback(() => {
      loadCloset();
    }, [loadCloset]),
  );

  const handleAddGarment = async (source: "camera" | "gallery") => {
    try {
      const picked =
        source === "camera"
          ? await pickImageFromCamera()
          : await pickImageFromGallery();
      if (!picked) return;

      setUploading(true);
      setLastAddedBadge(null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const added = await addClosetItem({
        imageBase64: picked.base64DataUri,
      });
      await loadCloset();
      setLastAddedBadge(
        added.aiSource === "gemini"
          ? `Added "${added.item.title}" · Tagged by Gemini Vision`
          : `Added "${added.item.title}" · Saved (fallback tags)`,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        "Could not save item",
        err instanceof Error ? err.message : "Failed to add garment.",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (item: WardrobeItem) => {
    Alert.alert("Remove from closet", `Delete "${item.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteClosetItem(item.id);
            await loadCloset();
          } catch (err) {
            Alert.alert(
              "Error",
              err instanceof Error ? err.message : "Could not delete item.",
            );
          }
        },
      },
    ]);
  };

  const visibleItems =
    filter === "all" ? items : items.filter((i) => i.category === filter);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable style={styles.retryBtn} onPress={loadCloset}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {lastAddedBadge ? (
          <Pressable
            style={styles.successBanner}
            onPress={() => setLastAddedBadge(null)}
          >
            <Ionicons name="checkmark-circle" size={16} color={Theme.emerald} />
            <Text style={styles.successText}>{lastAddedBadge}</Text>
            <Ionicons name="close" size={15} color={Theme.emerald} />
          </Pressable>
        ) : null}
        {/* Closet DNA Capsule Insights */}
        {dna ? (
          <View style={styles.dnaCard}>
            <View style={styles.dnaTop}>
              <View>
                <Text style={styles.dnaEyebrow}>CAPSULE WARDROBE DNA</Text>
                <Text style={styles.dnaHeadline}>
                  {dna.versatilityScore}/100 Versatility · ~{dna.estimatedOutfitCombos}{" "}
                  Combos
                </Text>
              </View>
              <View style={styles.dnaBadge}>
                <Ionicons name="sparkles" size={14} color={Theme.emerald} />
              </View>
            </View>

            {/* Palette Balance Bar */}
            <View style={styles.barWrap}>
              <View
                style={[
                  styles.barNeutral,
                  { flex: Math.max(10, dna.neutralPct) },
                ]}
              />
              {dna.accentPct > 0 ? (
                <View style={[styles.barAccent, { flex: dna.accentPct }]} />
              ) : null}
            </View>
            <View style={styles.paletteLabels}>
              <Text style={styles.paletteText}>
                Neutrals {dna.neutralPct}%
              </Text>
              <Text style={styles.paletteText}>
                Accents {dna.accentPct}%
              </Text>
            </View>

            <View style={styles.gapBox}>
              <Ionicons name="bulb-outline" size={15} color={Theme.ink} />
              <Text style={styles.gapText}>{dna.gapSuggestion}</Text>
            </View>
          </View>
        ) : null}

        {/* Add garment banner */}
        <View style={styles.addCard}>
          <View style={styles.addHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.addTitle}>Scan clothes you own</Text>
              <Text style={styles.addSubtitle}>
                Gemini Vision auto-tags category, colors, season, and style.
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countText}>{items.length}</Text>
            </View>
          </View>

          <View style={styles.addActions}>
            <Pressable
              style={[styles.primaryBtn, uploading && styles.disabled]}
              onPress={() => handleAddGarment("camera")}
              disabled={uploading}
            >
              <Ionicons name="camera" size={16} color={Theme.accentText} />
              <Text style={styles.primaryBtnText}>Quick Photo</Text>
            </Pressable>
            <Pressable
              style={[styles.secondaryBtn, uploading && styles.disabled]}
              onPress={() => handleAddGarment("gallery")}
              disabled={uploading}
            >
              <Ionicons name="images-outline" size={16} color={Theme.ink} />
              <Text style={styles.secondaryBtnText}>Gallery</Text>
            </Pressable>
          </View>

          {uploading ? (
            <View style={styles.uploadingRow}>
              <ActivityIndicator size="small" color={Theme.ink} />
              <Text style={styles.uploadingText}>
                Tagging garment with Gemini Vision...
              </Text>
            </View>
          ) : null}
        </View>

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_OPTIONS.map((cat) => {
            const active = filter === cat;
            const catCount =
              cat === "all"
                ? items.length
                : items.filter((i) => i.category === cat).length;
            return (
              <Pressable
                key={cat}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(cat)}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && styles.filterTextActive,
                  ]}
                >
                  {CATEGORY_LABELS[cat]}
                  {catCount > 0 ? ` (${catCount})` : ""}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading && items.length === 0 ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={Theme.ink} />
            <Text style={styles.emptyText}>Loading digital closet...</Text>
          </View>
        ) : visibleItems.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="shirt-outline" size={32} color={Theme.inkMuted} />
            <Text style={styles.emptyTitle}>
              {items.length === 0 ? "Your closet is empty" : "No items in this category"}
            </Text>
            <Text style={styles.emptyText}>
              {items.length === 0
                ? "Snap or upload 2–3 staples you already wear so Gemini Vision can match new purchases."
                : "Try another category filter or add a piece below."}
            </Text>
            {items.length === 0 ? (
              <Pressable
                style={[styles.primaryBtn, { flex: 0, paddingHorizontal: 18, marginTop: 6 }]}
                onPress={() => handleAddGarment("gallery")}
                disabled={uploading}
              >
                <Ionicons name="add-circle-outline" size={16} color={Theme.accentText} />
                <Text style={styles.primaryBtnText}>Add First Item</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.grid}>
            {visibleItems.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.imageWrap}>
                  <Image
                    source={{ uri: resolveApiAssetUrl(item.imageUrl) ?? undefined }}
                    style={styles.cardImage}
                    contentFit="cover"
                  />
                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() => handleDelete(item)}
                  >
                    <Ionicons name="trash-outline" size={14} color={Theme.ink} />
                  </Pressable>
                  <View style={styles.catBadge}>
                    <Text style={styles.catBadgeText}>
                      {formatCategoryLabel(item.category)}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>
                    {item.colors.join(" · ")} · {item.season}
                  </Text>
                  <View style={styles.tagsWrap}>
                    {item.styleTags.slice(0, 2).map((tag) => (
                      <View key={tag} style={styles.miniTag}>
                        <Text style={styles.miniTagText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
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
    gap: 14,
  },
  dnaCard: {
    backgroundColor: Theme.ink,
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  dnaTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dnaEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
    color: "#B5AFA6",
  },
  dnaHeadline: {
    fontSize: 17,
    fontWeight: "800",
    color: Theme.accentText,
    marginTop: 2,
  },
  dnaBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.emeraldBg,
    alignItems: "center",
    justifyContent: "center",
  },
  barWrap: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    flexDirection: "row",
    backgroundColor: "#2C2A27",
  },
  barNeutral: {
    backgroundColor: "#E5DFD5",
  },
  barAccent: {
    backgroundColor: "#22C55E",
  },
  paletteLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  paletteText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#CFCBC4",
  },
  gapBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: Theme.surface,
    borderRadius: 14,
    padding: 10,
  },
  gapText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: Theme.ink,
    fontWeight: "500",
  },
  addCard: {
    backgroundColor: Theme.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  addHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  addTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  addSubtitle: {
    fontSize: 13,
    color: Theme.inkSecondary,
    marginTop: 2,
  },
  countPill: {
    backgroundColor: Theme.surfaceAlt,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  countText: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  addActions: {
    flexDirection: "row",
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: Theme.ink,
    paddingVertical: 12,
    borderRadius: 14,
  },
  primaryBtnText: {
    color: Theme.accentText,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 12,
    borderRadius: 14,
  },
  secondaryBtnText: {
    color: Theme.ink,
    fontSize: 14,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.6,
  },
  uploadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  uploadingText: {
    fontSize: 12,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Theme.surface,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  filterPillActive: {
    backgroundColor: Theme.ink,
    borderColor: Theme.ink,
  },
  filterText: {
    fontSize: 12,
    fontWeight: "700",
    color: Theme.inkSecondary,
  },
  filterTextActive: {
    color: Theme.accentText,
  },
  emptyBox: {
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
  emptyText: {
    fontSize: 13,
    color: Theme.inkSecondary,
    textAlign: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  card: {
    width: "48%",
    backgroundColor: Theme.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Theme.border,
    overflow: "hidden",
  },
  imageWrap: {
    position: "relative",
    height: 165,
    backgroundColor: Theme.surfaceAlt,
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  deleteBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  catBadge: {
    position: "absolute",
    bottom: 8,
    left: 8,
    backgroundColor: "rgba(20,20,19,0.78)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  catBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  cardBody: {
    padding: 10,
    gap: 5,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.ink,
    lineHeight: 17,
  },
  cardMeta: {
    fontSize: 11,
    color: Theme.inkSecondary,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 2,
  },
  miniTag: {
    backgroundColor: Theme.surfaceAlt,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  miniTagText: {
    fontSize: 10,
    fontWeight: "600",
    color: Theme.inkSecondary,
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
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Theme.emeraldBg,
    borderWidth: 1,
    borderColor: Theme.emerald,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: Theme.emerald,
  },
});
