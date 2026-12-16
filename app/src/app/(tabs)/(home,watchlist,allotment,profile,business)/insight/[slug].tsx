// One Business Insight on its own page: only the story, opened from "Latest insights" and the research note.
// The IPO's numbers (price, dates, subscription, financials) stay on the IPO page, one tap away at the end.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ErrorState, PressableScale, Screen, Skeleton, Text } from "@/components/ui";
import { InsightEmpty, InsightSection } from "@/features/insights/components/InsightSection";
import { useInsight } from "@/features/insights/hooks";
import { useIpo } from "@/features/ipos/hooks";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { errorMessage } from "@/lib/supabase";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function InsightScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { data: ipo, isLoading, isError, error, refetch } = useIpo(slug);
  const insight = useInsight(ipo?.id);
  const [refreshing, setRefreshing] = useState(false);
  const name = ipo?.display_name ?? ipo?.name;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetch(), insight.refetch()]);
    } finally {
      setRefreshing(false);
    }
  }, [refetch, insight]);

  const loading = (isLoading && !ipo) || (ipo && insight.isLoading);

  return (
    <Screen>
      <PageHeader title={name ?? t("ipoList.insights.title")} subtitle={name ? t("ipoList.insights.title") : undefined} />
      {loading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: 14 }}>
          <Skeleton height={190} radius={radius.lg} />
          <Skeleton height={28} width="85%" />
          <Skeleton height={14} />
          <Skeleton height={14} width="70%" />
        </View>
      ) : isError || !ipo ? (
        <ErrorState message={error ? errorMessage(error) : undefined} onRetry={() => refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textMuted} colors={[colors.text]} />}
          showsVerticalScrollIndicator={false}
        >
          {insight.data ? <InsightSection insight={insight.data} ipo={ipo} /> : <InsightEmpty ipo={ipo} />}

          <PressableScale
            onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: ipo.slug } })}
            accessibilityRole="button"
            accessibilityLabel={t("ipoList.insights.openDetails", { name: name ?? "" })}
            style={[styles.ipoLink, { marginHorizontal: spacing.lg, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <View style={[styles.ipoIcon, { backgroundColor: colors.brandSoft }]}>
              <Ionicons name="stats-chart-outline" size={18} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="title">{t("ipoList.insights.ipoDetails")}</Text>
              <Text variant="caption" color="textMuted">
                {t("ipoList.insights.ipoDetailsSub")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </PressableScale>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ipoLink: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, marginTop: 18, borderWidth: StyleSheet.hairlineWidth },
  ipoIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
