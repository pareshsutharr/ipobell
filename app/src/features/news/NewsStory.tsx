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
import { useTheme } from "@/lib/theme/ThemeProvider";

export function NewsStory({ id }: { id: string | undefined }) {
  const { colors, spacing, radius } = useTheme();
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
      <PageHeader title={video ? "Video" : "News"} subtitle={item?.source} right={item ? <IconButton icon="share-social-outline" accessibilityLabel="Share this story" onPress={share} /> : undefined} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }}>
        {query.isLoading ? (
          <ListSkeleton />
        ) : query.error instanceof NewsNotSetUp ? (
          <EmptyState icon="newspaper-outline" title="News is being set up" message="Please check back soon." />
        ) : query.error ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !item ? (
          <EmptyState icon="newspaper-outline" title="This story is no longer here" message="Headlines are kept for three weeks." actionLabel="Back to the news" onAction={() => router.back()} />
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
              {item.source} · {shortAgo(item.publishedAt)}
            </Text>
            {item.summary ? (
              <Text variant="body" style={{ lineHeight: 24 }}>
                {item.summary}
              </Text>
            ) : null}
            <Button title={video ? "Watch the video" : `Read the full story on ${item.source}`} icon={video ? "play-outline" : "reader-outline"} fullWidth onPress={open} testID="news-open" />
            <Text variant="caption" color="textFaint">
              {item.summary ? `This summary and picture are from ${item.source}. ` : ""}The full {video ? "video" : "article"} belongs to its publisher and opens on the publisher’s own page, inside the app. Be IPO Ready does not write, check or endorse it, and nothing here is a recommendation to apply for or avoid any IPO.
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
