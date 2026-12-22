import { Image } from "expo-image";
import { useMemo, useState } from "react";
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Theme } from "@/constants/theme";

interface BeforeAfterCompareProps {
  beforeUri: string;
  afterUri: string;
  badgeText?: string;
}

export function BeforeAfterCompare({
  beforeUri,
  afterUri,
  badgeText,
}: BeforeAfterCompareProps) {
  const [ratio, setRatio] = useState(0.72);
  const [width, setWidth] = useState(320);

  // Store mutable gesture tracking inside a memoized closure (React 19 react-hooks/refs safe)
  const gestureController = useMemo(() => {
    const state = { width: 320, ratio: 0.72, startRatio: 0.72 };
    const update = (next: number) => {
      const clamped = Math.max(0.05, Math.min(0.95, next));
      state.ratio = clamped;
      setRatio(clamped);
    };
    const panResponder = PanResponder.create({
      // Let vertical ScrollView gestures win unless the user drags horizontally
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, gesture) =>
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.15 &&
        Math.abs(gesture.dx) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        state.startRatio = state.ratio;
      },
      onPanResponderMove: (_evt, gesture) => {
        if (state.width > 0) {
          // Use relative dx so child views (handle/badges) never cause jumps on Android
          update(state.startRatio + gesture.dx / state.width);
        }
      },
    });
    return {
      panResponder,
      setClampedRatio: update,
      setStageWidth: (w: number) => {
        state.width = w;
      },
    };
  }, []);

  const dividerLeft = Math.round(ratio * width);

  return (
    <View style={styles.wrapper}>
      <View
        style={styles.stage}
        onLayout={(e) => {
          const nextWidth = e.nativeEvent.layout.width;
          gestureController.setStageWidth(nextWidth);
          setWidth(nextWidth);
        }}
        {...gestureController.panResponder.panHandlers}
      >
        <Image
          source={{ uri: beforeUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top"
        />

        <View style={[styles.afterClip, { width: dividerLeft }]}>
          <Image
            source={{ uri: afterUri }}
            style={{ width, height: 390 }}
            contentFit="cover"
            contentPosition="top"
          />
        </View>

        <View style={[styles.dividerLine, { left: dividerLeft }]}>
          <View style={styles.handle}>
            <Text style={styles.handleGlyph}>⇄</Text>
          </View>
        </View>

        <View style={[styles.cornerTag, styles.leftTag]}>
          <Text style={styles.cornerTagText}>WEARING</Text>
        </View>
        <View style={[styles.cornerTag, styles.rightTag]}>
          <Text style={styles.cornerTagText}>ORIGINAL</Text>
        </View>

        {badgeText ? (
          <View style={styles.sourceBadge}>
            <Text style={styles.sourceBadgeText}>{badgeText}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.controlsRow}>
        <Pressable
          style={[styles.toggleBtn, ratio <= 0.12 && styles.toggleBtnActive]}
          onPress={() => gestureController.setClampedRatio(0.05)}
        >
          <Text
            style={[
              styles.toggleText,
              ratio <= 0.12 && styles.toggleTextActive,
            ]}
          >
            Before
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.toggleBtn,
            ratio > 0.12 && ratio < 0.88 && styles.toggleBtnActive,
          ]}
          onPress={() => gestureController.setClampedRatio(0.5)}
        >
          <Text
            style={[
              styles.toggleText,
              ratio > 0.12 && ratio < 0.88 && styles.toggleTextActive,
            ]}
          >
            Split View
          </Text>
        </Pressable>
        <Pressable
          style={[styles.toggleBtn, ratio >= 0.88 && styles.toggleBtnActive]}
          onPress={() => gestureController.setClampedRatio(0.95)}
        >
          <Text
            style={[
              styles.toggleText,
              ratio >= 0.88 && styles.toggleTextActive,
            ]}
          >
            Full Try-On
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  stage: {
    width: "100%",
    height: 390,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: Theme.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.border,
    position: "relative",
  },
  afterClip: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    overflow: "hidden",
  },
  dividerLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  handle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#141413",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  handleGlyph: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  cornerTag: {
    position: "absolute",
    top: 12,
    backgroundColor: "rgba(20, 20, 19, 0.72)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  leftTag: {
    left: 12,
  },
  rightTag: {
    right: 12,
  },
  cornerTagText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  sourceBadge: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    backgroundColor: "rgba(250, 248, 245, 0.92)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  sourceBadgeText: {
    color: Theme.ink,
    fontSize: 11,
    fontWeight: "700",
  },
  controlsRow: {
    flexDirection: "row",
    gap: 8,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Theme.surface,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: "center",
  },
  toggleBtnActive: {
    backgroundColor: Theme.ink,
    borderColor: Theme.ink,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: Theme.inkSecondary,
  },
  toggleTextActive: {
    color: Theme.accentText,
  },
});
