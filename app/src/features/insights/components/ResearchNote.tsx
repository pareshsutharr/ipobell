// Investor view: a short card from the team's insight; tapping it opens the full insight on its own page.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Chip, PressableScale, Section, Text } from "@/components/ui";
import type { IpoInsight } from "@/features/insights/types";
import { RatingBox } from "@/features/insights/components/RatingBox";
import { imageUri } from "@/features/insights/hooks";
import { parseRating } from "@/features/insights/rating";
import { houseViewDisclaimer, insightVitals, verdictMeta } from "@/features/insights/verdict";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function ResearchNote({ insight, slug }: { insight: IpoInsight; slug: string }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const verdict = verdictMeta(insight.verdict, t);
  const place = insightVitals(insight, t)[0]?.text;
  const rating = parseRating(insight.rating);

  return (
    <Section title={t("ipoList.insights.researchNote")} subtitle={t("ipoList.insights.researchNoteSub")}>
      {rating ? <RatingBox rating={rating} style={{ marginBottom: 12 }} /> : null}
      <PressableScale onPress={() => router.push({ pathname: "/insight/[slug]", params: { slug } })} accessibilityRole="button" accessibilityLabel={t("ipoList.insights.openFull")} style={[styles.card, { borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.surface }]}>
        {insight.hero_image_url ? <Image source={{ uri: imageUri(insight.hero_image_url, insight.updated_at) }} style={[styles.thumb, { borderRadius: radius.sm }]} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          {insight.headline ? (
            <Text variant="h3" numberOfLines={2}>
              {insight.headline}
            </Text>
          ) : null}
          {insight.summary ? (
            <Text variant="bodySm" color="textMuted" numberOfLines={3}>
              {insight.summary}
            </Text>
          ) : null}
          <View style={styles.meta}>
            {insight.verdict ? <Chip label={verdict.label} tone={verdict.tone} icon={verdict.icon} size="sm" variant="soft" /> : null}
            {place ? (
              <Text variant="caption" color="textFaint" numberOfLines={1}>
                {place}
              </Text>
            ) : null}
          </View>
          {insight.verdict && !rating ? (
            <Text variant="caption" color="textFaint">
              {houseViewDisclaimer(t)}
            </Text>
          ) : null}
          <View style={styles.link}>
            <Text variant="label" color="brand">
              {t("ipoList.insights.readFull")}
            </Text>
            <Ionicons name="arrow-forward" size={14} color={colors.brand} />
          </View>
        </View>
      </PressableScale>
    </Section>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  thumb: { width: 76, height: 76 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  link: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
});
