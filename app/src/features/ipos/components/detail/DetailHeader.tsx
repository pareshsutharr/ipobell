import { router } from "expo-router";
import React from "react";
import { Alert, StyleSheet, View } from "react-native";

import { IconButton, Text } from "@/components/ui";
import { useCommentCount } from "@/features/comments/api";
import { countBadge } from "@/features/comments/comments";
import { addToCalendar, shareIpo } from "@/features/ipos/components/detail/helpers";
import type { Ipo } from "@/features/ipos/types";
import { useIsWatched, useToggleWatchlist, WatchlistLimitError } from "@/features/watchlist/hooks";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function DetailHeader({ ipo, title }: { ipo: Ipo | undefined; title?: string }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const watched = useIsWatched(ipo?.id);
  const { toggle } = useToggleWatchlist();
  const badge = countBadge(useCommentCount(ipo?.id).data);

  const onStar = () => {
    if (!ipo) return;
    track("watchlist", { action: watched ? "remove" : "add", slug: ipo.slug, name: ipo.display_name ?? ipo.name });
    toggle(ipo.id, watched).catch((e) => {
      if (e instanceof WatchlistLimitError) {
        Alert.alert(t("ipoDetail.header.watchFull"), e.message);
      } else {
        Alert.alert(t("ipoDetail.header.watchError"), e instanceof Error ? e.message : String(e));
      }
    });
  };

  return (
    <View style={[styles.bar, { paddingHorizontal: spacing.xs, borderBottomColor: colors.border }]}>
      <IconButton icon="arrow-back" accessibilityLabel={t("ipoDetail.goBack")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <Text variant="title" numberOfLines={1} style={styles.title}>
        {title ?? ""}
      </Text>
      <View style={styles.actions}>
        <View>
          <IconButton
            icon="chatbubble-ellipses-outline"
            accessibilityLabel={badge ? t("ipoDetail.header.commentsCount", { n: badge }) : t("ipoDetail.header.comments")}
            onPress={() => ipo && router.push({ pathname: "/comments/[slug]", params: { slug: ipo.slug } })}
          />
          {badge ? (
            <View pointerEvents="none" style={[styles.badge, { backgroundColor: colors.brand, borderColor: colors.background }]}>
              <Text color={colors.textOnBrand} weight="bold" numeric style={styles.badgeText}>
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        <IconButton icon="calendar-outline" accessibilityLabel={t("ipoDetail.header.calendar")} onPress={() => ipo && addToCalendar(ipo, t)} />
        <IconButton icon="share-social-outline" accessibilityLabel={t("ipoDetail.share")} onPress={() => ipo && shareIpo(ipo, t)} />
        <IconButton
          icon={watched ? "bookmark" : "bookmark-outline"}
          active={watched}
          color={watched ? colors.primary : undefined}
          accessibilityLabel={watched ? t("card.removeWatch") : t("card.addWatch")}
          onPress={onStar}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 4, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { flex: 1 },
  actions: { flexDirection: "row" },
  badge: { position: "absolute", top: 3, right: 0, minWidth: 16, height: 16, borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 9, lineHeight: 12 },
});
