// The News view: IPO headlines, general or for one sector. Shown as a bottom tab and as a page opened from Get Listed. Each row is a headline, its publisher and its age; tapping
// it opens the publisher's page in the browser. The app stores and shows no article text.
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { Card, EmptyState, ErrorState, FilterChip, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { NewsNotSetUp, useNews, useNewsTopic } from "@/features/news/api";
import { groupByDay, shortAgo } from "@/features/news/news";
import { NEWS_TOPICS } from "@/features/news/topics";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { openExternal } from "@/lib/analytics";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** `askedTopic` opens on that topic (a link from Get Listed). `asTab` is the bottom tab: no back button. */
export function NewsView({ askedTopic, asTab }: { askedTopic?: string; asTab?: boolean }) {
  const { colors, spacing } = useTheme();
  const [topic, setTopic] = useNewsTopic(askedTopic);
  const query = useNews(topic);
  const days = useMemo(() => groupByDay(query.data ?? []), [query.data]);
  const label = NEWS_TOPICS.find((t) => t.key === topic)?.label ?? "All IPO news";

  return (
    <Screen>
      <PageHeader title="IPO news" subtitle={label} noBack={asTab} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          {NEWS_TOPICS.map((t) => (
            <FilterChip key={t.key} label={t.short} selected={t.key === topic} onPress={() => setTopic(t.key)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.textFaint} />}>
        {query.isLoading ? (
          <ListSkeleton />
        ) : query.error instanceof NewsNotSetUp ? (
          <EmptyState icon="newspaper-outline" title="News is being set up" message="Headlines will appear here soon." />
        ) : query.error ? (
          <ErrorState onRetry={() => query.refetch()} />
        ) : days.length === 0 ? (
          <EmptyState icon="newspaper-outline" title="No headlines yet" message={topic === "ipo" ? "New IPO headlines appear here through the day." : "Nothing on this topic in the last few days. Try All."} actionLabel={topic === "ipo" ? undefined : "Show all IPO news"} onAction={topic === "ipo" ? undefined : () => setTopic("ipo")} />
        ) : (
          days.map((day) => (
            <View key={day.heading} style={{ gap: 8 }}>
              <Text variant="overline" color="textFaint">
                {day.heading}
              </Text>
              <Card padding={0}>
                {day.items.map((item, i) => (
                  <PressableScale
                    key={item.id}
                    onPress={() => openExternal(item.url, "news")}
                    accessibilityRole="link"
                    accessibilityLabel={`${item.title}. ${item.source}. Opens in your browser.`}
                    scaleTo={0.99}
                    style={[styles.row, i < day.items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text variant="title">{item.title}</Text>
                      <Text variant="caption" color="textMuted">
                        {item.source} · {shortAgo(item.publishedAt)}
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={colors.textFaint} />
                  </PressableScale>
                ))}
              </Card>
            </View>
          ))
        )}
        <Text variant="caption" color="textFaint">
          Headlines are collected automatically from Google News and open on the publisher’s own page. Be IPO Ready does not write, check or endorse these articles, and nothing here is a recommendation to apply for or avoid any IPO.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
});
