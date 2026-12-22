import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Theme } from "@/constants/theme";
import {
  fetchHealth,
  fetchProfile,
  seedDemoProfile,
  updateProfileDisplayName,
  uploadProfilePhoto,
} from "@/lib/api";
import {
  activateOrCreatePersonalDeviceKey,
  createFreshPersonalDeviceKey,
  getApiBaseUrl,
  getDeviceKey,
  getPersonalDeviceKey,
  isUsingDemoProfile,
  resetOnboardingSeen,
  resolveApiAssetUrl,
  setApiBaseUrl,
  setDeviceKey,
} from "@/lib/config";
import {
  pickImageFromCamera,
  pickImageFromGallery,
} from "@/lib/image-utils";
import type { HealthStatus, Profile } from "@/lib/types";

export default function ProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [apiUrlInput, setApiUrlInput] = useState(getApiBaseUrl());
  const [nameInput, setNameInput] = useState("");
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [profRes, healthRes] = await Promise.all([
        fetchProfile(),
        fetchHealth(),
      ]);
      setProfile(profRes.profile);
      setHealth(healthRes);
      setNameInput(
        profRes.profile.isDemo ? "" : profRes.profile.displayName || "",
      );
      const verified = Boolean(
        profRes.profile.isAdultConfirmed && profRes.profile.consentAcceptedAt,
      );
      setIsAdultConfirmed(verified);
      setConsentAccepted(verified);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not connect to backend API.",
      );
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }, [loadAll]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  const handleSaveName = async () => {
    const clean = nameInput.trim();
    if (!clean) {
      Alert.alert("Enter a name", "Type the name you want to show on your profile.");
      return;
    }
    try {
      setBusy(true);
      if (isUsingDemoProfile()) {
        activateOrCreatePersonalDeviceKey();
      }
      const res = await updateProfileDisplayName(clean);
      setProfile(res.profile);
      await loadAll();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Saved", `Profile name updated to "${clean}".`);
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not update name.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUploadBasePhoto = async (source: "camera" | "gallery") => {
    if (!isAdultConfirmed || !consentAccepted) {
      Alert.alert(
        "Consent required",
        "Please toggle both switches to confirm 18+ age and authorize Clothsy AI to process your photo.",
      );
      return;
    }

    try {
      const picked =
        source === "camera"
          ? await pickImageFromCamera()
          : await pickImageFromGallery();
      if (!picked) return;

      setBusy(true);
      if (isUsingDemoProfile()) {
        activateOrCreatePersonalDeviceKey();
      }

      const res = await uploadProfilePhoto({
        imageBase64: picked.base64DataUri,
        isAdultConfirmed: true,
        consentAccepted: true,
        displayName: nameInput.trim() || "My Profile",
      });
      setProfile(res.profile);
      await loadAll();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        "Photo saved",
        "Your personal profile is persisted on this device and ready for Clothsy AI try-ons.",
      );
    } catch (err) {
      Alert.alert(
        "Upload failed",
        err instanceof Error ? err.message : "Could not upload photo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchPersonal = async () => {
    setBusy(true);
    try {
      activateOrCreatePersonalDeviceKey();
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleStartFreshProfile = async () => {
    Alert.alert(
      "Start a fresh profile?",
      "This opens a brand-new empty closet on this device so you can test from scratch.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Start Fresh",
          onPress: async () => {
            setBusy(true);
            try {
              createFreshPersonalDeviceKey();
              setIsAdultConfirmed(false);
              setConsentAccepted(false);
              setNameInput("");
              await loadAll();
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const handleActivateDemo = async () => {
    try {
      setBusy(true);
      setDeviceKey("demo-alex");
      const res = await seedDemoProfile();
      setProfile(res.profile);
      await loadAll();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        "Demo Profile Active",
        "Loaded Alex's closet (5 items) and pre-cached try-on preview.",
      );
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not activate demo profile.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReplayOnboarding = async () => {
    await resetOnboardingSeen();
    router.push("/(tabs)");
  };

  const handleSaveApiUrl = async () => {
    const cleaned = apiUrlInput.trim();
    if (!/^https?:\/\//i.test(cleaned)) {
      Alert.alert("Invalid URL", "Enter a URL starting with https:// or http://");
      return;
    }
    setApiBaseUrl(cleaned);
    try {
      setBusy(true);
      const healthRes = await fetchHealth();
      setHealth(healthRes);
      await loadAll();
      Alert.alert("Connected", `Backend active at ${getApiBaseUrl()}`);
    } catch (err) {
      Alert.alert(
        "Unreachable",
        err instanceof Error ? err.message : "Check that your backend API is running.",
      );
    } finally {
      setBusy(false);
    }
  };

  const personalKey = getPersonalDeviceKey();
  const onDemo = isUsingDemoProfile();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Pressable style={styles.retryBtn} onPress={loadAll}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Shopper Photo & Consent Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Base Photo for Virtual Try-On</Text>
        <Text style={styles.cardDesc}>
          Use a well-lit front-facing photo. We never process images of minors or
          run try-ons without explicit consent.
        </Text>

        <View style={styles.photoRow}>
          {profile?.basePhotoUrl ? (
            <Image
              source={{ uri: resolveApiAssetUrl(profile.basePhotoUrl) ?? undefined }}
              style={styles.basePhoto}
              contentFit="cover"
              contentPosition="top"
            />
          ) : (
            <View style={[styles.basePhoto, styles.photoEmpty]}>
              <Ionicons name="person-outline" size={30} color={Theme.inkMuted} />
            </View>
          )}
          <View style={styles.photoInfo}>
            <Text style={styles.profileLabel}>
              {profile?.displayName ?? "No profile"}
            </Text>
            <Text
              style={[
                styles.statusTag,
                !(profile?.isAdultConfirmed && profile?.consentAcceptedAt) && {
                  color: Theme.amber,
                },
              ]}
            >
              {profile?.isAdultConfirmed && profile?.consentAcceptedAt
                ? "Consent verified ✓"
                : "Consent required"}
            </Text>
            <Text style={styles.keyMeta}>Session: {getDeviceKey()}</Text>
          </View>
        </View>

        <View style={styles.nameRow}>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Your name (e.g. Maya)"
            placeholderTextColor={Theme.inkMuted}
            style={[styles.urlInput, { flex: 1 }]}
          />
          <Pressable
            style={[styles.saveNameBtn, busy && styles.disabled]}
            onPress={handleSaveName}
            disabled={busy}
          >
            <Text style={styles.saveNameBtnText}>Save</Text>
          </Pressable>
        </View>

        <View style={styles.switchRow}>
          <Switch
            value={isAdultConfirmed}
            onValueChange={setIsAdultConfirmed}
            trackColor={{ false: Theme.border, true: Theme.ink }}
          />
          <Text style={styles.switchLabel}>
            I confirm the person in this photo is 18+ years old.
          </Text>
        </View>

        <View style={styles.switchRow}>
          <Switch
            value={consentAccepted}
            onValueChange={setConsentAccepted}
            trackColor={{ false: Theme.border, true: Theme.ink }}
          />
          <Text style={styles.switchLabel}>
            I authorize Clothsy AI to process this photo solely for my try-ons.
          </Text>
        </View>

        <View style={styles.btnRow}>
          <Pressable
            style={[styles.primaryBtn, busy && styles.disabled]}
            onPress={() => handleUploadBasePhoto("camera")}
            disabled={busy}
          >
            <Ionicons name="camera" size={16} color={Theme.accentText} />
            <Text style={styles.primaryBtnText}>Take Photo</Text>
          </Pressable>
          <Pressable
            style={[styles.secondaryBtn, busy && styles.disabled]}
            onPress={() => handleUploadBasePhoto("gallery")}
            disabled={busy}
          >
            <Ionicons name="images-outline" size={16} color={Theme.ink} />
            <Text style={styles.secondaryBtnText}>Choose Photo</Text>
          </Pressable>
        </View>
      </View>

      {/* Profile Switcher & Demo Mode Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Profiles &amp; Demo Mode</Text>
        <Text style={styles.cardDesc}>
          Switch between your own private closet and Alex&apos;s preloaded demo
          without losing your saved outfits.
        </Text>

        {onDemo && personalKey ? (
          <Pressable
            style={[styles.primaryBtn, busy && styles.disabled]}
            onPress={handleSwitchPersonal}
            disabled={busy}
          >
            <Ionicons name="person" size={16} color={Theme.accentText} />
            <Text style={styles.primaryBtnText}>Return to My Closet</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.secondaryBtn, busy && styles.disabled]}
            onPress={handleStartFreshProfile}
            disabled={busy}
          >
            <Ionicons name="person-add-outline" size={16} color={Theme.ink} />
            <Text style={styles.secondaryBtnText}>Start Brand-New Personal Profile</Text>
          </Pressable>
        )}

        <View style={styles.btnRow}>
          <Pressable
            style={[styles.secondaryBtn, busy && styles.disabled]}
            onPress={handleActivateDemo}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator size="small" color={Theme.ink} />
            ) : (
              <Ionicons name="sparkles-outline" size={16} color={Theme.ink} />
            )}
            <Text style={styles.secondaryBtnText}>
              {onDemo ? "Reset Demo" : "Try Demo (Alex)"}
            </Text>
          </Pressable>
          <Pressable
            style={styles.secondaryBtn}
            onPress={handleReplayOnboarding}
          >
            <Ionicons name="help-circle-outline" size={16} color={Theme.ink} />
            <Text style={styles.secondaryBtnText}>Welcome Tour</Text>
          </Pressable>
        </View>
      </View>

      {/* Backend API & Diagnostics */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Backend API Connection</Text>
        <Text style={styles.cardDesc}>
          Connected to Vercel by default. Override with http://10.0.2.2:3000 for
          a local Next.js server in the Android Emulator.
        </Text>

        <TextInput
          value={apiUrlInput}
          onChangeText={setApiUrlInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://wearcheck-api.vercel.app"
          placeholderTextColor={Theme.inkMuted}
          style={styles.urlInput}
        />

        <Pressable style={styles.primaryBtn} onPress={handleSaveApiUrl}>
          <Text style={styles.primaryBtnText}>Save &amp; Test Connection</Text>
        </Pressable>

        {health ? (
          <View style={styles.diagBox}>
            <Text style={styles.diagText}>
              • Clothsy AI: {health.clothsyMode.toUpperCase()}
              {health.clothsyCreditsRemaining != null
                ? ` (${health.clothsyCreditsRemaining} credits left)`
                : ""}
            </Text>
            <Text style={styles.diagText}>
              • Gemini Vision:{" "}
              {health.geminiConfigured ? "Connected" : "Local fallback"}
            </Text>
            <Text style={styles.diagText}>
              • Storage: {health.storageDriver.toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
  card: {
    backgroundColor: Theme.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: Theme.ink,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: Theme.inkSecondary,
  },
  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  basePhoto: {
    width: 78,
    height: 98,
    borderRadius: 16,
    backgroundColor: Theme.surfaceAlt,
  },
  photoEmpty: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Theme.border,
  },
  photoInfo: {
    flex: 1,
    gap: 4,
  },
  profileLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: Theme.ink,
  },
  statusTag: {
    fontSize: 12,
    fontWeight: "700",
    color: Theme.emerald,
  },
  keyMeta: {
    fontSize: 11,
    color: Theme.inkMuted,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  switchLabel: {
    flex: 1,
    fontSize: 12,
    color: Theme.ink,
    lineHeight: 17,
  },
  btnRow: {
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
    paddingVertical: 13,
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
    paddingVertical: 13,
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
  urlInput: {
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Theme.ink,
  },
  diagBox: {
    backgroundColor: Theme.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  diagText: {
    fontSize: 12,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  saveNameBtn: {
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  saveNameBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.ink,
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
