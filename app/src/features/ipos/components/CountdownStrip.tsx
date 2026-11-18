// The coloured strip across the top of an IPO row: "Opens in 1 day 1 hr", "Closes in 3 hr 20 min", "Lists in 2 days".
import { Ionicons } from "@expo/vector-icons";
import React, { useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";

import { useToneColors } from "@/components/ui/Chip";
import { Text } from "@/components/ui/Text";
import { currentMinute, ipoCountdown, subscribeMinute, type Countdown } from "@/features/ipos/countdown";
import type { IpoListItem } from "@/features/ipos/types";

type Row = Pick<IpoListItem, "status" | "open_date" | "close_date" | "allotment_date" | "listing_date" | "dates_tba">;

/** The countdown for an IPO, refreshed while the row is on screen. */
export function useIpoCountdown(ipo: Row): Countdown | null {
  const now = useSyncExternalStore(subscribeMinute, currentMinute, currentMinute);
  return ipoCountdown(ipo, now);
}

export function CountdownStrip({ countdown }: { countdown: Countdown }) {
  const tone = useToneColors(countdown.tone);
  return (
    <View style={[styles.strip, { backgroundColor: tone.bg }]} accessibilityRole="text" accessibilityLabel={`${countdown.text}. ${countdown.when}`}>
      <Ionicons name={countdown.icon} size={14} color={tone.fg} />
      <Text variant="caption" color={tone.fg} weight="semibold" numeric numberOfLines={1} style={{ flexShrink: 1 }}>
        {countdown.text}
      </Text>
      <View style={{ flex: 1 }} />
      <Text variant="caption" color={tone.fg} numeric numberOfLines={1} style={{ opacity: 0.85, fontSize: 11 }}>
        {countdown.when}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 8, marginBottom: 12 },
});
