// The square AI button in the home header, on the right of the Investor | Business switch. It carries the
// Be IPO Ready AI mark (the brand's orange disc reading "AI" on the AI gradient, with a sparkle) and opens
// the assistant.
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { AI_FROM, AI_TO } from "@/features/ipos/components/ask/AskParts";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** The Be IPO Ready AI mark on its own: a rounded square, for the header button and anywhere else it is needed. */
export function AiBrandMark({ size = 46 }: { size?: number }) {
  const { fonts } = useTheme();
  const disc = size * 0.6;
  return (
    <View style={[styles.square, { width: size, height: size, borderRadius: size * 0.3 }]}>
      <GradientFill from={AI_FROM} to={AI_TO} />
      <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: palette.discOrange }]}>
        <Text style={{ fontFamily: fonts.extrabold, fontSize: disc * 0.44, lineHeight: disc * 0.52, color: "#FFFFFF", letterSpacing: -0.3 }}>AI</Text>
      </View>
      <Ionicons name="sparkles" size={size * 0.26} color="#FFFFFF" style={[styles.spark, { top: size * 0.07, right: size * 0.07 }]} />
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
  square: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  disc: { alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.85)" },
  spark: { position: "absolute" },
});
