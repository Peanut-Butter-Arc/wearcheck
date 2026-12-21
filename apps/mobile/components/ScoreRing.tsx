import { StyleSheet, Text, View } from "react-native";
import { Theme } from "@/constants/theme";

interface ScoreRingProps {
  score: number;
  label?: string;
}

export function ScoreRing({ score, label = "Closet Match" }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const isHigh = clamped >= 75;
  const isMid = clamped >= 50 && clamped < 75;

  const badgeBg = isHigh
    ? Theme.emeraldBg
    : isMid
      ? Theme.amberBg
      : Theme.crimsonBg;
  const badgeColor = isHigh
    ? Theme.emerald
    : isMid
      ? Theme.amber
      : Theme.crimson;

  return (
    <View style={[styles.container, { backgroundColor: badgeBg, borderColor: badgeColor }]}>
      <Text style={[styles.scoreText, { color: badgeColor }]}>{clamped}%</Text>
      <Text style={[styles.labelText, { color: badgeColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minWidth: 88,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreText: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  labelText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginTop: 2,
  },
});
