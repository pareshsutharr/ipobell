// The AI assistant on the home screen: an ask bar that opens the assistant, and ready questions that open it with
// the question already sent.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { AI_FROM, AI_TO } from "@/features/ipos/components/ask/AskParts";
import { AiBrandMark } from "./AiButton";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

import { STARTERS } from "./assistant";

export function AssistantCard() {
  const { colors, spacing, mode } = useTheme();
  const t = useT();
  const dark = mode === "dark";
  const open = (q?: string) => {
    track("assistant_open", { from: "home", ready: q ? 1 : 0 });
    router.push(q ? { pathname: "/assistant", params: { q } } : "/assistant");
  };

  return (
    <View style={[styles.card, { marginHorizontal: spacing.lg, backgroundColor: colors.surface, borderColor: dark ? colors.border : "#E3E6F5" }]}>
      {/* a thin gradient line along the top edge marks the card as AI */}
      <View style={styles.edge} pointerEvents="none">
        <GradientFill from={AI_FROM} to={AI_TO} />
      </View>
      <View style={styles.head}>
        <AiBrandMark size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title">{t("assistant.home.title")}</Text>
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {t("assistant.home.sub")}
          </Text>
        </View>
      </View>

      <PressableScale onPress={() => open()} accessibilityRole="button" accessibilityLabel={t("assistant.home.a11y")} style={[styles.bar, { backgroundColor: dark ? colors.surfaceAlt : "#F3F4F8" }]}>
        <Ionicons name="sparkles-outline" size={16} color={dark ? "#A5B4FC" : AI_FROM} />
        <Text variant="body" color="textFaint" style={{ flex: 1 }} numberOfLines={1}>
          {t("assistant.home.placeholder")}
        </Text>
        <View style={styles.go}>
          <GradientFill from={AI_FROM} to={AI_TO} />
          <Ionicons name="arrow-up" size={16} color="#FFFFFF" />
        </View>
      </PressableScale>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {STARTERS.slice(0, 4).map((key) => (
          <PressableScale key={key} onPress={() => open(t(key))} accessibilityRole="button" style={[styles.chip, { borderColor: dark ? colors.border : "#D8DEFA", backgroundColor: dark ? "rgba(129,140,248,0.10)" : "#EEF1FD" }]}>
            <Text variant="caption" weight="semibold" color={dark ? "#C7D2FE" : "#2E3FC2"} numberOfLines={1}>
              {t(key)}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12, overflow: "hidden" },
  edge: { position: "absolute", top: 0, left: 0, right: 0, height: 3 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 999, paddingLeft: 14, paddingRight: 5, height: 46 },
  go: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, height: 32, justifyContent: "center", maxWidth: 260 },
});
