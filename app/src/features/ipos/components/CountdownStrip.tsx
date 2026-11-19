// The coloured header across the top of an IPO box (the box takes its border from the same colour): "Opens in 1 day 1 hr", "Closes in 3 hr 20 min", "Lists in 2 days".
import { Ionicons } from "@expo/vector-icons";
import React, { useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";

import { useToneColors } from "@/components/ui/Chip";
import { Text } from "@/components/ui/Text";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { currentMinute, ipoCountdown, subscribeMinute, type Countdown } from "@/features/ipos/countdown";
import { countdownLabel } from "@/features/ipos/countdownText";
import { useT } from "@/lib/i18n";
import type { IpoListItem } from "@/features/ipos/types";

type Row = Pick<IpoListItem, "status" | "open_date" | "close_date" | "allotment_date" | "listing_date" | "dates_tba">;

/** The current time, refreshed about every half minute while something on screen is using it. */
export function useNowMinute(): number {
  return useSyncExternalStore(subscribeMinute, currentMinute, currentMinute);
}

/** The countdown for an IPO, refreshed while the row is on screen. */
export function useIpoCountdown(ipo: Row): Countdown | null {
  return ipoCountdown(ipo, useNowMinute());
}

export function CountdownStrip({ countdown }: { countdown: Countdown }) {
  const tone = useToneColors(countdown.tone);
  const { mode } = useTheme();
  const text = countdownLabel(countdown, useT());
  // a solid header: white letters on the deep light-mode colours, dark letters on the bright dark-mode ones
  const ink = mode === "dark" ? "#0B0F14" : "#FFFFFF";
  return (
    <View style={[styles.strip, { backgroundColor: tone.fg }]} accessibilityRole="text" accessibilityLabel={`${text}. ${countdown.when}`}>
      <Ionicons name={countdown.icon} size={14} color={ink} />
      <Text variant="caption" color={ink} weight="semibold" numeric numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </Text>
      <View style={{ flex: 1 }} />
      <Text variant="caption" color={ink} numeric numberOfLines={1} style={{ opacity: 0.9, fontSize: 11 }}>
        {countdown.when}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 30 },
});
