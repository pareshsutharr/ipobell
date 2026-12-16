// The Be IPO Ready AI mark (the brand's orange disc reading "AI", with a sparkle) and a button that opens the
// assistant with it.
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { AI_FROM } from "@/features/ipos/components/ask/AskParts";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** The Be IPO Ready AI mark: the brand's orange disc reading "AI", with a small sparkle. */
export function AiBrandMark({ size = 46 }: { size?: number }) {
  const { fonts } = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.discOrange }]}>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: size * 0.4, lineHeight: size * 0.48, color: "#FFFFFF", letterSpacing: -0.3 }}>AI</Text>
      </View>
      <Ionicons name="sparkles" size={size * 0.34} color={AI_FROM} style={[styles.spark, { top: -size * 0.08, right: -size * 0.1 }]} />
    </View>
  );
}

export function AiButton({ height = 46 }: { height?: number }) {
  const t = useT();
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        track("assistant_open", { from: "header" });
        router.push("/assistant");
      }}
      accessibilityRole="button"
      accessibilityLabel={t("assistant.home.a11y")}
      hitSlop={6}
    >
      <AiBrandMark size={height} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: "center", justifyContent: "center" },
  spark: { position: "absolute" },
});
