// The two "main menus" in the home header: Investor | Business. A sliding pill on the dark header band.
// The selected side is a glossy pill in that side's colour: blue for Investor, gold for Business.
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { GradientFill } from "@/components/ui/GradientFill";
import { Text } from "@/components/ui/Text";
import { usePerspective, type Perspective } from "@/features/perspective/store";
import { track } from "@/lib/analytics";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const OPTIONS: { value: Perspective; label: TranslationKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: "investor", label: "shell.perspective.investor", icon: "trending-up" },
  { value: "business", label: "shell.perspective.business", icon: "briefcase" },
];

export function PerspectiveSwitch({ compact }: { compact?: boolean }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const perspective = usePerspective((s) => s.perspective);
  const setPerspective = usePerspective((s) => s.setPerspective);
  const [width, setWidth] = useState(0);
  const index = perspective === "business" ? 1 : 0;
  const x = useSharedValue(0);
  const segW = width / 2;

  useEffect(() => {
    x.set(withSpring(index * segW, { damping: 20, stiffness: 240 }));
  }, [index, segW, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={[styles.track, { borderRadius: radius.pill, backgroundColor: colors.switchTrack, height: compact ? 38 : 46, borderColor: colors.switchTrack }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 8)}
      accessibilityRole="tablist"
    >
      {width > 0 ? (
        <Animated.View style={[styles.thumb, { width: segW, borderRadius: radius.pill }, thumb]}>
          <GradientFill from={colors.switchFrom} to={colors.switchTo} />
        </Animated.View>
      ) : null}
      {OPTIONS.map((o) => {
        const selected = o.value === perspective;
        const fg = selected ? colors.switchText : colors.headerMuted;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (!selected) {
                Haptics.selectionAsync().catch(() => undefined);
                track("perspective_switch", { to: o.value });
                setPerspective(o.value);
              }
            }}
            style={styles.segment}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Ionicons name={o.icon} size={16} color={fg} />
            <Text variant="title" color={fg} weight={selected ? "bold" : "medium"}>
              {t(o.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", padding: 3, position: "relative", borderWidth: 1 },
  thumb: { position: "absolute", top: 3, bottom: 3, left: 3, overflow: "hidden" },
  segment: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
