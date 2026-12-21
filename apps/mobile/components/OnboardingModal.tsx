import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Theme } from "@/constants/theme";

interface OnboardingModalProps {
  visible: boolean;
  onChooseDemo: () => void;
  onChoosePersonal: () => void;
}

export function OnboardingModal({
  visible,
  onChooseDemo,
  onChoosePersonal,
}: OnboardingModalProps) {
  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.brandRow}>
            <Image
              source={require("../assets/images/splash-icon.png")}
              style={styles.logo}
              contentFit="contain"
            />
            <View>
              <Text style={styles.eyebrow}>BEFORE-YOU-BUY AI COPILOT</Text>
              <Text style={styles.title}>Welcome to WearCheck</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>
            Stop guessing online. Verify how a piece fits your body and your
            existing wardrobe before you spend a dollar.
          </Text>

          <View style={styles.stepsBox}>
            <StepRow
              icon="shirt-outline"
              title="1. Digital Closet"
              desc="Snap clothes you already own — Gemini Vision tags every piece automatically."
            />
            <StepRow
              icon="analytics-outline"
              title="2. Match, Duplicates & Cost-Per-Wear"
              desc="Paste a store link or snap a garment to see unlocked outfits and catch duplicates."
            />
            <StepRow
              icon="body-outline"
              title="3. Clothsy AI Virtual Try-On"
              desc="See it realistically on your body with explicit 18+ consent and before/after slider."
            />
          </View>

          <Pressable style={styles.primaryBtn} onPress={onChooseDemo}>
            <Ionicons name="sparkles" size={18} color={Theme.accentText} />
            <Text style={styles.primaryBtnText}>
              Try Instantly with Demo Closet
            </Text>
          </Pressable>

          <Pressable style={styles.secondaryBtn} onPress={onChoosePersonal}>
            <Ionicons name="person-add-outline" size={17} color={Theme.ink} />
            <Text style={styles.secondaryBtnText}>
              Set Up My Own Photo &amp; Closet
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function StepRow({
  icon,
  title,
  desc,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepIcon}>
        <Ionicons name={icon} size={18} color={Theme.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepDesc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 20, 19, 0.58)",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: Theme.bg,
    borderRadius: 28,
    padding: 22,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 14,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logo: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
    color: Theme.emerald,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: Theme.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Theme.inkSecondary,
  },
  stepsBox: {
    backgroundColor: Theme.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  stepIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Theme.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: Theme.ink,
  },
  stepDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: Theme.inkSecondary,
    marginTop: 1,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Theme.ink,
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryBtnText: {
    color: Theme.accentText,
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Theme.surface,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 13,
    borderRadius: 16,
  },
  secondaryBtnText: {
    color: Theme.ink,
    fontSize: 14,
    fontWeight: "700",
  },
});
