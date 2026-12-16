// "Ask AI" on every IPO page: tap a ready question (the ones that matter at this stage of the issue first), or tap
// the box to type your own. Opens the chat (/ask-drhp).
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { cardQuestions, questionLabel } from "@/features/ipos/askInstant";
import { AI_FROM, AI_TO, AiMark } from "@/features/ipos/components/ask/AskParts";
import type { Ipo } from "@/features/ipos/types";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function AskIpoSection({ ipo }: { ipo: Ipo }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const open = (q?: string) => router.push({ pathname: "/ask-drhp", params: q ? { slug: ipo.slug, q } : { slug: ipo.slug } });
  return (
    <View style={[styles.outer, { borderRadius: radius.lg + 1 }]}>
      <GradientFill from={AI_FROM} to={AI_TO} horizontal />
      <View style={[styles.inner, { backgroundColor: colors.surface, borderRadius: radius.lg }]}>
        <View style={styles.head}>
          <AiMark size={32} />
          <View style={{ flex: 1 }}>
            <Text variant="h3">{t("ipoDetail.ask.title")}</Text>
            <Text variant="caption" color="textMuted">
              {t("ipoDetail.ask.sub")}
            </Text>
          </View>
        </View>

        <View style={styles.chips}>
          {cardQuestions(ipo.status).map((q) => (
            <PressableScale key={q} onPress={() => open(q)} accessibilityRole="button" accessibilityLabel={t("ipoDetail.ask.chip", { q: questionLabel(q, t) })} style={[styles.chip, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
              <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                {questionLabel(q, t)}
              </Text>
            </PressableScale>
          ))}
        </View>

        <PressableScale onPress={() => open()} accessibilityRole="button" accessibilityLabel={t("ipoDetail.ask.own")} style={[styles.box, { borderColor: colors.borderStrong, borderRadius: 24 }]}>
          <Ionicons name="sparkles-outline" size={16} color={colors.textFaint} />
          <Text variant="body" color="textFaint" style={{ flex: 1 }} numberOfLines={1}>
            {t("ipoDetail.ask.placeholder", { name: ipo.display_name ?? ipo.name })}
          </Text>
          <View style={styles.go}>
            <GradientFill from={AI_FROM} to={AI_TO} />
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </View>
        </PressableScale>

        <Text variant="caption" color="textFaint" style={{ fontSize: 11, lineHeight: 15 }}>
          {t("ipoDetail.ask.noticeShort")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { overflow: "hidden", padding: 1.5, marginHorizontal: 16, marginVertical: 8 },
  inner: { padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, maxWidth: "100%" },
  box: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 14, paddingRight: 4, height: 48 },
  go: { width: 38, height: 38, borderRadius: 19, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
