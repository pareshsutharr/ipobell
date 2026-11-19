import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";

import { defaultSegment } from "@/features/ipos/defaultSegment";
import { ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { Disclaimer, EmptyState, ErrorState, FilterChip, IconButton, ListSkeleton, PressableScale, Screen, SegmentedControl, Text } from "@/components/ui";
import { BusinessPromo } from "@/features/business/components/BusinessPromo";
import { BusinessStrip } from "@/features/business/components/BusinessStrip";
import { LatestInsights } from "@/features/insights/components/LatestInsights";
import { useInsightMarkers } from "@/features/insights/hooks";
import { PerspectiveSwitch } from "@/features/perspective/PerspectiveSwitch";
import { usePerspective } from "@/features/perspective/store";
import { IpoCard } from "@/features/ipos/components/IpoCard";
import { PromotedBlock } from "@/features/ipos/components/PromotedBlock";
import { useIpos, useIposPaged } from "@/features/ipos/hooks";
import { flattenPages, totalOf } from "@/features/ipos/paging";
import type { Board, IpoListItem, IpoStatus } from "@/features/ipos/types";
import { openExternal } from "@/lib/analytics";
import { env } from "@/lib/env";
import { BrandLogo } from "@/features/shell/components/Brand";
import { useTheme } from "@/lib/theme/ThemeProvider";

type Row = { kind: "ipo"; ipo: IpoListItem; index: number };

const SEGMENTS: IpoStatus[] = ["open", "upcoming", "closed", "listed"];

const EMPTY_COPY: Record<IpoStatus, { title: string; message: string }> = {
  open: { title: "No IPOs open right now", message: "Check Upcoming for issues opening soon. We'll ring the bell when one opens." },
  upcoming: { title: "Nothing on the calendar yet", message: "New IPOs appear here as soon as they're announced." },
  closed: { title: "No IPOs awaiting listing", message: "Issues that have closed and are waiting to list show up here." },
  listed: { title: "No listings found", message: "Try a different board filter." },
};

function isStatus(v: unknown): v is IpoStatus {
  return typeof v === "string" && (SEGMENTS as string[]).includes(v);
}

export default function HomeScreen() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ segment?: string }>();
  // The tab the person picked (or a link asked for). null = not picked yet: the app chooses the first tab that has IPOs.
  const [chosen, setChosen] = useState<IpoStatus | null>(isStatus(params.segment) ? params.segment : null);
  const [board, setBoardRaw] = useState<Board | null>(null);
  const perspective = usePerspective((s) => s.perspective);
  const business = perspective === "business";
  const markers = useInsightMarkers();

  // Derived state: a new deep-link param (e.g. from a push tap) switches the segment during render.
  const [seenParam, setSeenParam] = useState(params.segment);
  if (params.segment !== seenParam) {
    setSeenParam(params.segment);
    if (isStatus(params.segment)) setChosen(params.segment);
  }

  // All four queries run so segment counts are visible; only the active one drives the list.
  // Open and Upcoming are short. Closed and Listed load a page at a time as the user scrolls.
  const open = useIpos("open", { board });
  const upcoming = useIpos("upcoming", { board });
  const closed = useIposPaged("closed", { board });
  const listed = useIposPaged("listed", { board });
  const closedRows = useMemo(() => flattenPages(closed.data?.pages), [closed.data]);
  const listedRows = useMemo(() => flattenPages(listed.data?.pages), [listed.data]);
  // Nothing open? Start on Upcoming; nothing there either? Closed, then Listed. Once the person taps a tab, it stays.
  const segment: IpoStatus = chosen ?? defaultSegment({ open: open.data?.length, upcoming: upcoming.data?.length, closed: closed.data ? closedRows.length : undefined, listed: listed.data ? listedRows.length : undefined });
  const setSegment = setChosen;
  // filtering by board keeps the tab the person is looking at, instead of jumping to another one
  const setBoard = (b: Board | null) => {
    setChosen(segment);
    setBoardRaw(b);
  };
  const byStatus = { open, upcoming, closed, listed } as const;
  const active = byStatus[segment];
  const paged = segment === "closed" ? closed : segment === "listed" ? listed : null;
  const activeData: IpoListItem[] | undefined = segment === "open" ? open.data : segment === "upcoming" ? upcoming.data : segment === "closed" ? (closed.data ? closedRows : undefined) : listed.data ? listedRows : undefined;
  const activeTotal = paged ? totalOf(paged.data?.pages) : activeData?.length;

  const rows = useMemo<Row[]>(() => {
    const data = activeData ?? [];
    const out: Row[] = [];
    data.forEach((ipo, index) => {
      out.push({ kind: "ipo", ipo, index });
    });
    return out;
  }, [activeData]);

  const hasNextPage = paged?.hasNextPage ?? false;
  const isFetchingNextPage = paged?.isFetchingNextPage ?? false;
  const fetchNextPage = paged?.fetchNextPage;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage?.();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const onWatchlistLimit = useCallback(() => {
    Alert.alert("Watchlist is full", "You can watch up to 50 IPOs. Remove one to add another.");
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => <IpoCard ipo={item.ipo} index={item.index} onWatchlistLimit={onWatchlistLimit} />,
    [onWatchlistLimit],
  );
  const keyExtractor = useCallback((item: Row) => item.ipo.id, []);

  const onRefresh = useCallback(() => {
    void Promise.all([open.refetch(), upcoming.refetch(), closed.refetch(), listed.refetch(), markers.refetch()]);
  }, [open, upcoming, closed, listed, markers]);

  const Header = (
    <View style={{ paddingBottom: spacing.xs, gap: spacing.md }}>
      {business ? <BusinessStrip /> : null}
      {business ? <LatestInsights /> : null}
      <PromotedBlock lists={[open.data, upcoming.data]} onWatchlistLimit={onWatchlistLimit} />
      <SegmentedControl
        value={segment}
        onChange={setSegment}
        options={[
          { value: "open", label: "Open", count: open.data?.length },
          { value: "upcoming", label: "Upcoming", count: upcoming.data?.length },
          { value: "closed", label: "Closed", count: totalOf(closed.data?.pages) },
          { value: "listed", label: "Listed" },
        ]}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }}>
        <FilterChip label="All" selected={board === null} onPress={() => setBoard(null)} />
        <FilterChip label="Mainboard" selected={board === "mainboard"} onPress={() => setBoard("mainboard")} />
        <FilterChip label="SME" selected={board === "sme"} onPress={() => setBoard("sme")} />
        <FilterChip label="Calendar" icon="calendar-outline" onPress={() => router.push("/calendar")} />
        <FilterChip label="News" icon="newspaper-outline" onPress={() => router.push("/news")} />
        <FilterChip label="Forum" icon="chatbubbles-outline" onPress={() => router.push("/forum")} />
        <FilterChip label="By state" icon="location-outline" onPress={() => router.push("/states")} />
        <FilterChip label="By sector" icon="pie-chart-outline" onPress={() => router.push("/sectors")} />
        <FilterChip label="Compare" icon="git-compare-outline" onPress={() => router.push("/compare")} />
      </ScrollView>
      {segment === "listed" ? (
        <PressableScale onPress={() => router.push("/listing-stats")} accessibilityRole="button" accessibilityLabel="Open listing statistics" style={[styles.statsLink, { marginHorizontal: spacing.lg, borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="stats-chart-outline" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text variant="title">Listing statistics</Text>
            <Text variant="caption" color="textMuted">
              Average listing gain and hit rate, SME against Mainboard
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </PressableScale>
      ) : null}
    </View>
  );

  const Footer = (
    <View style={{ paddingVertical: spacing.xl, gap: spacing.md }}>
      {paged ? (
        isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading more IPOs" />
        ) : paged.isFetchNextPageError ? (
          <PressableScale onPress={loadMore} accessibilityRole="button" style={styles.attribution}>
            <Text variant="caption" color="primary" weight="semibold">
              Could not load more. Tap to try again.
            </Text>
          </PressableScale>
        ) : !hasNextPage && rows.length > 0 ? (
          <Text variant="caption" color="textFaint" align="center">
            All {activeTotal ?? rows.length} shown
          </Text>
        ) : null
      ) : null}
      {business ? null : <BusinessPromo />}
      <Disclaimer compact />
      <PressableScale onPress={() => openExternal(env.links.dataAttribution, "IPO Guru attribution")} style={styles.attribution} accessibilityRole="link">
        <Text variant="caption" color="textFaint">
          Data by{" "}
        </Text>
        <Text variant="caption" color="primary" weight="semibold">
          IPO Guru
        </Text>
        <Ionicons name="open-outline" size={11} color={colors.primary} />
      </PressableScale>
    </View>
  );

  let body: React.ReactNode;
  if (active.isLoading && !activeData) {
    body = (
      <View>
        {Header}
        <ListSkeleton count={5} />
      </View>
    );
  } else if (active.isError && !activeData) {
    body = (
      <View>
        {Header}
        <ErrorState message={active.error instanceof Error ? active.error.message : undefined} onRetry={() => active.refetch()} />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={rows}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={Header}
        ListFooterComponent={Footer}
        ListEmptyComponent={<EmptyState icon="pulse-outline" title={EMPTY_COPY[segment].title} message={EMPTY_COPY[segment].message} />}
        refreshControl={<RefreshControl refreshing={active.isRefetching && !isFetchingNextPage} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={{ paddingTop: spacing.xs }}
        showsVerticalScrollIndicator={false}
      />
    );
  }

  return (
    <Screen>
      <View style={[styles.topBar, { paddingHorizontal: spacing.lg }]}>
        <View style={styles.wordmark}>
          <BrandLogo height={36} />
        </View>
        <View style={styles.actions}>
          <IconButton icon="search-outline" accessibilityLabel="Search IPOs" onPress={() => router.push("/search")} />
          <IconButton icon="notifications-outline" accessibilityLabel="Notification settings" onPress={() => router.push("/notifications")} />
        </View>
      </View>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <PerspectiveSwitch />
      </View>
      <View style={{ flex: 1 }}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, paddingBottom: 10 },
  wordmark: { flexDirection: "row", alignItems: "center", gap: 10 },
  actions: { flexDirection: "row", gap: 8 },
  attribution: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  statsLink: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
});
