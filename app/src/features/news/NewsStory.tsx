// One news story inside the app: the publisher's picture, the headline, who published it and when, and the short
// summary the publisher wrote for its own feed. The full article stays the publisher's: a button opens it on the
// publisher's page, inside the app. A video shows its thumbnail and a button to watch it.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";

import { Button, EmptyState, ErrorState, IconButton, ListSkeleton, Screen, Text } from "@/components/ui";
import { NewsNotSetUp, useNewsItem } from "@/features/news/api";
import { shortAgo } from "@/features/news/news";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { openInApp } from "@/lib/browser";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function NewsStory({ id }: { id: string | undefined }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const query = useNewsItem(id);
  const item = query.data ?? null;
  const video = item?.kind === "video";

  const open = () => {
    if (item) void openInApp(item.url, video ? "news_video" : "news", colors.background);
  };
  const share = () => {
    if (!item) return;
    track("news_share", { kind: item.kind });
    Share.share({ message: `${item.title}\n${item.url}` }).catch(() => undefined);
  };

  return (
    <Screen>
      <PageHeader title={video ? t("news.story.video") : t("news.story.news")} subtitle={item?.source} right={item ? <IconButton icon="share-social-outline" accessibilityLabel={t("news.story.shareA11y")} onPress={share} /> : undefined} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }}>
        {query.isLoading ? (
          <ListSkeleton />
        ) : query.error instanceof NewsNotSetUp ? (
          <EmptyState icon="newspaper-outline" title={t("news.view.notSetUpTitle")} message={t("news.common.checkBack")} />
        ) : query.error ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !item ? (
          <EmptyState icon="newspaper-outline" title={t("news.story.goneTitle")} message={t("news.story.goneMsg")} actionLabel={t("news.story.back")} onAction={() => router.back()} />
        ) : (
          <>
            {item.imageUrl ? (
              <View style={[styles.hero, { borderRadius: radius.md, backgroundColor: colors.surfaceAlt }]}>
                <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" accessible={false} />
                {video ? (
                  <View style={styles.play}>
                    <Ionicons name="play" size={26} color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
            ) : null}
            <Text variant="h2">{item.title}</Text>
            <Text variant="caption" color="textMuted">
              {item.source} · {shortAgo(item.publishedAt, new Date(), t)}
            </Text>
            {item.summary ? (
              <Text variant="body" style={{ lineHeight: 24 }}>
                {item.summary}
              </Text>
            ) : null}
            <Button title={video ? t("news.story.watch") : t("news.story.readOn", { source: item.source })} icon={video ? "play-outline" : "reader-outline"} fullWidth onPress={open} testID="news-open" />
            <Text variant="caption" color="textFaint">
              {item.summary ? `${t("news.story.fromSource", { source: item.source })} ` : ""}
              {video ? t("news.story.footerVideo") : t("news.story.footerArticle")}
            </Text>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: "100%", aspectRatio: 16 / 9, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
});
