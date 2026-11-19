// Forum: topics from app users, most recently active first, filtered by category.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { Button, Chip, EmptyState, ErrorState, FilterChip, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { ForumError, useForumTopics } from "@/features/forum/api";
import { categoryLabel, FORUM_CATEGORIES, FORUM_FAILURE_TEXT, FORUM_NOTE, repliesText, type ForumCategory, type ForumTopic } from "@/features/forum/forum";
import { Avatar } from "@/features/profile/Avatar";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { timeAgo } from "@/lib/format";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function ForumScreen() {
  const { colors, spacing, radius } = useTheme();
  const [category, setCategory] = useState<ForumCategory | null>(null);
  const query = useForumTopics(category);
  const topics = useMemo(() => (query.data?.pages ?? []).flat(), [query.data]);
  const failure = query.error instanceof ForumError ? query.error.kind : query.error ? "failed" : null;

  const renderItem = ({ item }: { item: ForumTopic }) => (
    <PressableScale
      onPress={() => router.push({ pathname: "/forum/[id]", params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${repliesText(item.replies)}. By ${item.authorName}.`}
      scaleTo={0.99}
      style={[styles.card, { borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.surface, opacity: item.hidden ? 0.6 : 1 }]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Chip label={categoryLabel(item.category)} tone="info" size="sm" variant="soft" />
        {item.hidden ? <Chip label="Hidden after reports" tone="warning" size="sm" variant="soft" /> : null}
      </View>
      <Text variant="title" numberOfLines={2}>
        {item.title}
      </Text>
      <Text variant="bodySm" color="textMuted" numberOfLines={2}>
        {item.body}
      </Text>
      <View style={styles.meta}>
        <Avatar value={item.authorAvatar} name={item.authorName} size={20} />
        <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
          {item.authorName} · {timeAgo(item.lastActivityAt)}
        </Text>
        <Ionicons name="chatbubble-outline" size={13} color={colors.textFaint} />
        <Text variant="caption" color="textMuted">
          {item.replies}
        </Text>
      </View>
    </PressableScale>
  );

  return (
    <Screen>
      <PageHeader title="Forum" subtitle="Ask and discuss with other app users" />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <FilterChip label="All" selected={category === null} onPress={() => setCategory(null)} />
          {FORUM_CATEGORIES.map((c) => (
            <FilterChip key={c.key} label={c.label} selected={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={topics}
        keyExtractor={(t) => t.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={colors.textFaint} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <Button title="Start a topic" icon="create-outline" onPress={() => router.push(category ? { pathname: "/forum/new", params: { category } } : "/forum/new")} testID="forum-new" />
            <Text variant="caption" color="textFaint">
              {FORUM_NOTE}
            </Text>
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ListSkeleton />
          ) : failure ? (
            failure === "not_set_up" ? <EmptyState icon="chatbubbles-outline" title="The forum is being set up" message="Please check back soon." /> : <ErrorState message={FORUM_FAILURE_TEXT[failure]} onRetry={() => void query.refetch()} />
          ) : (
            <EmptyState icon="chatbubbles-outline" title="No topics yet" message={category ? `Nobody has started a topic in ${categoryLabel(category)} yet. Be the first.` : "Be the first to start a topic."} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
