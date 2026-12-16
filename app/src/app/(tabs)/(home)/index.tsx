import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { defaultSegment } from "@/features/ipos/defaultSegment";
import { ActivityIndicator, Alert, FlatList, PanResponder, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Disclaimer, EmptyState, ErrorState, FilterChip, GradientFill, IconButton, ListSkeleton, PressableScale, SegmentedControl, Text } from "@/components/ui";
import { useUnreadAlerts } from "@/features/alerts/hooks";
import { AiButton } from "@/features/assistant/AiButton";
import { AssistantCard } from "@/features/assistant/AssistantCard";
import { BusinessPromo } from "@/features/business/components/BusinessPromo";
import { BusinessBanner } from "@/features/business/components/BusinessBanner";
import { LatestInsights } from "@/features/insights/components/LatestInsights";
import { useInsightMarkers } from "@/features/insights/hooks";
import { PerspectiveSwitch } from "@/features/perspective/PerspectiveSwitch";
import { usePerspective } from "@/features/perspective/store";
import { InvestorBanner } from "@/features/ipos/components/InvestorBanner";
import { IpoCard } from "@/features/ipos/components/IpoCard";
import { PromotedBlock } from "@/features/ipos/components/PromotedBlock";
import { useIpos, useIposPaged } from "@/features/ipos/hooks";
import { flattenPages, totalOf } from "@/features/ipos/paging";
import type { Board, IpoListItem, IpoStatus } from "@/features/ipos/types";
import { openExternal } from "@/lib/analytics";
import { env } from "@/lib/env";
import { BrandLogo } from "@/features/shell/components/Brand";
import { InstallAppCard } from "@/features/shell/components/InstallAppCard";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

type Row = { kind: "ipo"; ipo: IpoListItem; index: number };

const SEGMENTS: IpoStatus[] = ["open", "upcoming", "closed", "listed"];

/** A sideways drag starts counting as a swipe after this many points, and must be mostly sideways. */
const SWIPE_START = 24;
/** On letting go, the tab changes if the finger went this far, or was moving this fast (points per millisecond). */
const SWIPE_DISTANCE = 56;
const SWIPE_SPEED = 0.4;

/** The tab one step to the right (+1) or left (-1); stays put at either end. */
export function nextSegment(current: IpoStatus, step: 1 | -1): IpoStatus {
  const i = SEGMENTS.indexOf(current) + step;
  return SEGMENTS[Math.max(0, Math.min(SEGMENTS.length - 1, i))];
}

/**
 * Follows a finger on the list and turns a sideways swipe into a change of tab. It keeps what it needs to know
 * (where the rows start on screen, how far the list is scrolled, the tab in front) outside React's state, because
 * none of it should redraw the screen.
 */
class SegmentSwipe {
  top = 0;
  headerHeight = 0;
  scrollY = 0;
  segment: IpoStatus = "open";
  onChange: (s: IpoStatus) => void = () => undefined;

  /** The tab now in front, and how to change it. */
  follow(segment: IpoStatus, onChange: (s: IpoStatus) => void) {
    this.segment = segment;
    this.onChange = onChange;
  }

  /** A new measurement of the screen. */
  note(m: { top?: number; headerHeight?: number; scrollY?: number }) {
    Object.assign(this, m);
  }

  handlers = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => {
      const rowsStartAt = this.top + this.headerHeight - this.scrollY;
      if (g.y0 < rowsStartAt) return false;
      return Math.abs(g.dx) > SWIPE_START && Math.abs(g.dx) > Math.abs(g.dy) * 2;
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) < SWIPE_DISTANCE && Math.abs(g.vx) < SWIPE_SPEED) return;
      const next = nextSegment(this.segment, g.dx < 0 ? 1 : -1);
      if (next === this.segment) return;
      Haptics.selectionAsync().catch(() => undefined);
      this.onChange(next);
    },
  }).panHandlers;
}

function isStatus(v: unknown): v is IpoStatus {
  return typeof v === "string" && (SEGMENTS as string[]).includes(v);
}

export default function HomeScreen() {
  const { colors, spacing, headerDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const t = useT();
  const params = useLocalSearchParams<{ segment?: string }>();
  // The tab the person picked (or a link asked for). null = not picked yet: the app chooses the first tab that has IPOs.
  const [chosen, setChosen] = useState<IpoStatus | null>(isStatus(params.segment) ? params.segment : null);
  const [board, setBoardRaw] = useState<Board | null>(null);
  const perspective = usePerspective((s) => s.perspective);
  const business = perspective === "business";
  const markers = useInsightMarkers();
  const unread = useUnreadAlerts();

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

  // Swiping sideways on the list moves to the next or previous tab (Open, Upcoming, Closed, Listed).
  // A swipe that starts on the banner, the insights or the filter chips is left alone: those scroll sideways themselves.
  const [swipe] = useState(() => new SegmentSwipe());
  const area = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    swipe.follow(segment, setChosen);
  }, [swipe, segment]);

  const onWatchlistLimit = useCallback(() => {
    Alert.alert(t("ipoList.home.watchFullTitle"), t("ipoList.home.watchFullBody"));
  }, [t]);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => <IpoCard ipo={item.ipo} index={item.index} onWatchlistLimit={onWatchlistLimit} />,
    [onWatchlistLimit],
  );
  const keyExtractor = useCallback((item: Row) => item.ipo.id, []);

  const onRefresh = useCallback(() => {
    void Promise.all([open.refetch(), upcoming.refetch(), closed.refetch(), listed.refetch(), markers.refetch()]);
  }, [open, upcoming, closed, listed, markers]);

  const Header = (
    <View style={{ paddingBottom: spacing.xs, gap: spacing.md }} onLayout={(e) => swipe.note({ headerHeight: e.nativeEvent.layout.height })}>
      <InstallAppCard />
      <AssistantCard />
      {business ? <BusinessBanner /> : <InvestorBanner />}
      {business ? <LatestInsights /> : null}
      <PromotedBlock lists={[open.data, upcoming.data]} onWatchlistLimit={onWatchlistLimit} />
      <SegmentedControl
        value={segment}
        onChange={setSegment}
        options={[
          { value: "open", label: t("status.open"), count: open.data?.length },
          { value: "upcoming", label: t("status.upcoming"), count: upcoming.data?.length },
          { value: "closed", label: t("status.closed"), count: totalOf(closed.data?.pages) },
          { value: "listed", label: t("status.listed") },
        ]}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }}>
        <FilterChip label={t("home.all")} selected={board === null} onPress={() => setBoard(null)} />
        <FilterChip label={t("home.mainboard")} selected={board === "mainboard"} onPress={() => setBoard("mainboard")} />
        <FilterChip label={t("home.sme")} selected={board === "sme"} onPress={() => setBoard("sme")} />
        <FilterChip label={t("home.calendar")} icon="calendar-outline" onPress={() => router.push("/calendar")} />
        <FilterChip label={t("home.forum")} icon="chatbubbles-outline" onPress={() => router.push("/forum")} />
        <FilterChip label={t("home.byState")} icon="location-outline" onPress={() => router.push("/states")} />
        <FilterChip label={t("home.bySector")} icon="pie-chart-outline" onPress={() => router.push("/sectors")} />
        <FilterChip label={t("home.compare")} icon="git-compare-outline" onPress={() => router.push("/compare")} />
      </ScrollView>
      {segment === "listed" ? (
        <PressableScale onPress={() => router.push("/listing-stats")} accessibilityRole="button" accessibilityLabel={t("ipoList.home.openStats")} style={[styles.statsLink, { marginHorizontal: spacing.lg, borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="stats-chart-outline" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{t("home.listingStats")}</Text>
            <Text variant="caption" color="textMuted">
              {t("ipoList.home.statsSub")}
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
          <ActivityIndicator color={colors.primary} accessibilityLabel={t("ipoList.home.loadingMore")} />
        ) : paged.isFetchNextPageError ? (
          <PressableScale onPress={loadMore} accessibilityRole="button" style={styles.attribution}>
            <Text variant="caption" color="primary" weight="semibold">
              {t("ipoList.home.loadMoreFailed")}
            </Text>
          </PressableScale>
        ) : !hasNextPage && rows.length > 0 ? (
          <Text variant="caption" color="textFaint" align="center">
            {t("ipoList.home.allShown", { n: activeTotal ?? rows.length })}
          </Text>
        ) : null
      ) : null}
      {business ? null : <BusinessPromo />}
      <Disclaimer compact />
      <PressableScale onPress={() => openExternal(env.links.dataAttribution, "IPO Guru attribution")} style={styles.attribution} accessibilityRole="link">
        <Text variant="caption" color="textFaint">
          {t("ipoList.home.dataBy")}{" "}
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
        ListEmptyComponent={<EmptyState icon="pulse-outline" title={t(`home.empty.${segment}.title`)} message={t(`home.empty.${segment}.message`)} />}
        refreshControl={<RefreshControl refreshing={active.isRefetching && !isFetchingNextPage} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
        onScroll={(e) => swipe.note({ scrollY: e.nativeEvent.contentOffset.y })}
        scrollEventThrottle={32}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={{ paddingTop: spacing.md }}
        showsVerticalScrollIndicator={false}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* the header is a dark band, so the clock and battery are drawn light while this screen is in front */}
      {focused && headerDark ? <StatusBar style="light" /> : null}
      <View style={[styles.band, { paddingTop: insets.top }]}>
        <GradientFill from={colors.headerFrom} to={colors.headerTo} />
        <View style={[styles.topBar, { paddingHorizontal: spacing.lg }]}>
          <View style={styles.wordmark}>
            <BrandLogo height={38} onDark={headerDark} />
          </View>
          <View style={styles.actions}>
            <IconButton icon="search-outline" color={colors.headerText} accessibilityLabel={t("ipoList.home.search")} onPress={() => router.push("/search")} />
            <IconButton icon="bookmark-outline" color={colors.headerText} accessibilityLabel={t("ipoList.home.openWatchlist")} onPress={() => router.push("/watchlist")} />
            <View>
              <IconButton icon="notifications-outline" color={colors.headerText} accessibilityLabel={unread ? t("ipoList.home.notificationsNew", { n: unread }) : t("ipoList.home.notifications")} onPress={() => router.push("/alerts")} />
              {unread ? <View style={[styles.unread, { borderColor: colors.headerFrom }]} pointerEvents="none" /> : null}
            </View>
          </View>
        </View>
        {/* Investor | Business, with the AI assistant in a square on the right */}
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <PerspectiveSwitch />
          </View>
          <AiButton height={46} />
        </View>
      </View>
      <View ref={area} style={{ flex: 1 }} onLayout={() => area.current?.measureInWindow((_x, y) => swipe.note({ top: y }))} {...swipe.handlers}>
        {body}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unread: { position: "absolute", top: 8, right: 9, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, backgroundColor: "#EF4444" },
  band: { borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: "hidden" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, paddingBottom: 12 },
  wordmark: { flexDirection: "row", alignItems: "center", gap: 10 },
  actions: { flexDirection: "row", gap: 4 },
  attribution: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  statsLink: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
});
