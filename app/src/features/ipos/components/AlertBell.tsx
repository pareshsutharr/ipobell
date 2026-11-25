// The bell beside "Invest now": turns alerts for one IPO on or off. On a tap it rings: the bell swings left and
// right a few times and settles, with a small pop, and a ring spreads out from the button when alerts go on.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  on: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
}

/** Degrees of each swing, getting smaller until the bell is still. */
const SWINGS = [-22, 20, -16, 12, -7, 0];
const SWING_MS = 70;

export function AlertBell({ on, onPress, accessibilityLabel, testID }: Props) {
  const { colors } = useTheme();
  const angle = useSharedValue(0);
  const pop = useSharedValue(1);
  const wave = useSharedValue(0);

  const ring = () => {
    angle.set(withSequence(...SWINGS.map((deg) => withTiming(deg, { duration: SWING_MS, easing: Easing.inOut(Easing.quad) }))));
    pop.set(withSequence(withTiming(1.18, { duration: 110 }), withTiming(1, { duration: 220 })));
    if (!on) {
      // alerts are being turned on: one ring spreads out and fades
      wave.set(0);
      wave.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) }));
    }
    onPress();
  };

  const bell = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }, { scale: pop.get() }] }));
  const halo = useAnimatedStyle(() => ({ opacity: wave.get() === 0 ? 0 : 0.5 * (1 - wave.get()), transform: [{ scale: 1 + 0.45 * wave.get() }] }));

  return (
    <Pressable
      onPress={ring}
      hitSlop={6}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.button, { borderColor: on ? colors.primary : colors.borderStrong, backgroundColor: on ? colors.primarySoft : colors.surface }]}
    >
      <Animated.View pointerEvents="none" style={[styles.halo, { borderColor: colors.primary }, halo]} />
      {/* the bell swings from its top, like a real one */}
      <Animated.View style={[styles.swing, bell]}>
        <Ionicons name={on ? "notifications" : "notifications-outline"} size={20} color={on ? colors.primary : colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: 12, borderWidth: 2 },
  swing: { transformOrigin: "50% 0%" },
});
