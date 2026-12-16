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
import { NEWS_CHIPS, topicLabel, topicShort } from "@/features/news/topics";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** `askedTopic` opens on that topic (a link from Get Listed). `asTab` is the bottom tab: no back button. */
export function NewsView({ askedTopic, asTab }: { askedTopic?: string; asTab?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const [topic, setTopic] = useNewsTopic(askedTopic);
  const prefs = useNewsPrefs();
  const mine = useMemo(() => prefs.data?.topics ?? [], [prefs.data]);
  const query = useNews(topic, mine);
  const days = useMemo(() => groupByDay(query.data ?? [], new Date(), t), [query.data, t]);
  const label = topic === MY_NEWS ? t("news.view.mySubtitle", { topics: followingText(mine, t) }) : topicLabel(NEWS_CHIPS.some((c) => c.key === topic) ? topic : "ipo", t);

  return (
    <Screen>
      <PageHeader title={t("news.view.title")} subtitle={label} noBack={asTab} right={asTab ? <IconButton icon="options-outline" accessibilityLabel={t("news.view.chooseA11y")} onPress={() => router.push("/my-news")} /> : undefined} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          {asTab ? <FilterChip label={t("news.my.title")} icon="star-outline" selected={topic === MY_NEWS} onPress={() => (mine.length ? setTopic(MY_NEWS) : router.push("/my-news"))} /> : null}
          {NEWS_CHIPS.map((c) => (
            <FilterChip key={c.key} label={topicShort(c.key, t)} selected={c.key === topic} onPress={() => setTopic(c.key)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.textFaint} />}>
        {query.isLoading ? (
          <ListSkeleton />
        ) : query.error instanceof NewsNotSetUp ? (
          <EmptyState icon="newspaper-outline" title={t("news.view.notSetUpTitle")} message={t("news.view.notSetUpMsg")} />
        ) : query.error ? (
          <ErrorState onRetry={() => query.refetch()} />
        ) : topic === MY_NEWS && mine.length === 0 ? (
          <EmptyState icon="star-outline" title={t("news.view.chooseTitle")} message={t("news.view.chooseMsg")} actionLabel={t("news.view.chooseAction")} onAction={() => router.push("/my-news")} />
        ) : days.length === 0 ? (
          <EmptyState icon={topic === "videos" ? "videocam-outline" : "newspaper-outline"} title={topic === "videos" ? t("news.view.noVideos") : t("news.view.noHeadlines")} message={topic === "ipo" ? t("news.view.emptyIpo") : topic === "videos" ? t("news.view.emptyVideos") : t("news.view.emptyTopic")} actionLabel={topic === "ipo" ? undefined : t("news.view.showAll")} onAction={topic === "ipo" ? undefined : () => setTopic("ipo")} />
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
                    accessibilityLabel={`${item.kind === "video" ? `${t("news.view.videoA11y")} ` : ""}${item.title}. ${item.source}.`}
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
                        {item.source} · {shortAgo(item.publishedAt, new Date(), t)}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </Card>
            </View>
          ))
        )}
        <Text variant="caption" color="textFaint">
          {t("news.view.footer")}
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
