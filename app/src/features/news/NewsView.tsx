// The News view: IPO headlines, general or for one sector. Shown as a bottom tab and as a page opened from Get Listed. Each row is a headline, its publisher and its age; tapping
// it opens the publisher's page inside the app. The app stores and shows no article text; a picture is the
// publisher's own, loaded from the publisher's server.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { Card, EmptyState, ErrorState, FilterChip, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { NewsNotSetUp, useNews, useNewsTopic } from "@/features/news/api";
import { groupByDay, shortAgo } from "@/features/news/news";
import { MY_NEWS, followingText, useNewsPrefs } from "@/features/news/prefs";
import { NEWS_CHIPS } from "@/features/news/topics";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** `askedTopic` opens on that topic (a link from Get Listed). `asTab` is the bottom tab: no back button. */
export function NewsView({ askedTopic, asTab }: { askedTopic?: string; asTab?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const [topic, setTopic] = useNewsTopic(askedTopic);
  const prefs = useNewsPrefs();
  const mine = useMemo(() => prefs.data?.topics ?? [], [prefs.data]);
  const query = useNews(topic, mine);
  const days = useMemo(() => groupByDay(query.data ?? []), [query.data]);
  const label = topic === MY_NEWS ? `My news: ${followingText(mine)}` : (NEWS_CHIPS.find((t) => t.key === topic)?.label ?? "All IPO news");

  return (
    <Screen>
      <PageHeader title="IPO news" subtitle={label} noBack={asTab} right={asTab ? <IconButton icon="options-outline" accessibilityLabel="Choose my news and alerts" onPress={() => router.push("/my-news")} /> : undefined} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          {asTab ? <FilterChip label="My news" icon="star-outline" selected={topic === MY_NEWS} onPress={() => (mine.length ? setTopic(MY_NEWS) : router.push("/my-news"))} /> : null}
          {NEWS_CHIPS.map((t) => (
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
        ) : topic === MY_NEWS && mine.length === 0 ? (
          <EmptyState icon="star-outline" title="Choose your news" message="Tick the topics you care about and they appear here together. You can also get an alert when new stories arrive." actionLabel="Choose my topics" onAction={() => router.push("/my-news")} />
        ) : days.length === 0 ? (
          <EmptyState icon={topic === "videos" ? "videocam-outline" : "newspaper-outline"} title={topic === "videos" ? "No videos yet" : "No headlines yet"} message={topic === "ipo" ? "New IPO headlines appear here through the day." : topic === "videos" ? "IPO videos appear here when they are published." : "Nothing on this topic in the last few days. Try All."} actionLabel={topic === "ipo" ? undefined : "Show all IPO news"} onAction={topic === "ipo" ? undefined : () => setTopic("ipo")} />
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
                    onPress={() => router.push({ pathname: asTab ? "/story" : "/news-story", params: { id: item.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.kind === "video" ? "Video. " : ""}${item.title}. ${item.source}.`}
                    scaleTo={0.99}
                    style={[styles.row, i < day.items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                  >
                    {item.imageUrl ? (
                      <View style={[styles.thumb, { borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }]}>
                        <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={item.id} accessible={false} />
                        {item.kind === "video" ? (
                          <View style={styles.play}>
                            <Ionicons name="play" size={16} color="#FFFFFF" />
                          </View>
                        ) : null}
                      </View>
                    ) : item.kind === "video" ? (
                      <View style={[styles.thumb, styles.center, { borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }]}>
                        <Ionicons name="play" size={18} color={colors.textFaint} />
                      </View>
                    ) : null}
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text variant="title" numberOfLines={4}>
                        {item.title}
                      </Text>
                      <Text variant="caption" color="textMuted" numberOfLines={1}>
                        {item.source} · {shortAgo(item.publishedAt)}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </Card>
            </View>
          ))
        )}
        <Text variant="caption" color="textFaint">
          Headlines, pictures and videos are collected automatically from publishers’ feeds, Google News and YouTube, with a link to each publisher’s own page. Be IPO Ready does not write, check or endorse them, and nothing here is a recommendation to apply for or avoid any IPO.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  thumb: { width: 92, height: 64, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  play: { position: "absolute", right: 6, bottom: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
});
