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
  uploadProfilePhoto,
} from "@/lib/api";
import {
  getApiBaseUrl,
  getDeviceKey,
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
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(true);
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [profRes, healthRes] = await Promise.all([
        fetchProfile(),
        fetchHealth(),
      ]);
      setProfile(profRes.profile);
      setHealth(healthRes);
    } catch (err) {
      console.warn(err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  const handleUploadBasePhoto = async (source: "camera" | "gallery") => {
    if (!isAdultConfirmed || !consentAccepted) {
      Alert.alert(
        "Consent required",
        "Please confirm you are 18+ and authorize Clothsy AI to process your photo.",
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
      if (getDeviceKey() === "demo-alex") {
        setDeviceKey(`android-user-${Date.now()}`);
      }

      const res = await uploadProfilePhoto({
        imageBase64: picked.base64DataUri,
        isAdultConfirmed: true,
        consentAccepted: true,
        displayName: "My Android Profile",
      });
      setProfile(res.profile);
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

  const handleActivateDemo = async () => {
    try {
      setBusy(true);
      setDeviceKey("demo-alex");
      const res = await seedDemoProfile();
      setProfile(res.profile);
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
    setApiBaseUrl(apiUrlInput);
    try {
      setBusy(true);
      await loadAll();
      Alert.alert("Connected", `Backend active at ${getApiBaseUrl()}`);
    } catch {
      Alert.alert("Unreachable", "Check that your backend API is running.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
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
            <Text style={styles.statusTag}>
              {profile?.isAdultConfirmed && profile?.consentAcceptedAt
                ? "Consent verified"
                : "Consent pending"}
            </Text>
            <Text style={styles.keyMeta}>Session: {getDeviceKey()}</Text>
          </View>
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

      {/* Demo Mode Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Judge Demo Mode</Text>
        <Text style={styles.cardDesc}>
          Restores Alex&apos;s preloaded 5-item closet and cached try-on so you
          can evaluate the full flow without spending API credits.
        </Text>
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
            <Text style={styles.secondaryBtnText}>Reset Demo</Text>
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
});
