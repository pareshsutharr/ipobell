// IPOs of one state (or the "Not specified" group), loaded a page at a time, with a status filter.
import { todayIst } from "@/features/applications/family";
import { oneYearBefore } from "@/features/ipos/indiaMap";
import { useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View } from "react-native";

import { Disclaimer, EmptyState, ErrorState, FilterChip, ListSkeleton, Screen, Text } from "@/components/ui";
import { IpoCard } from "@/features/ipos/components/IpoCard";
import { useIposByState, useStateCounts } from "@/features/ipos/hooks";
import { flattenPages, totalOf } from "@/features/ipos/paging";
import { isNotSetUpError, paramToState, stateLabel } from "@/features/ipos/states";
import type { IpoListItem, IpoStatus } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const STATUSES: IpoStatus[] = ["open", "upcoming", "closed", "listed"];

export default function StateIposScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ state: string }>();
  const state = paramToState(params.state);
  const [status, setStatus] = useState<IpoStatus | null>(null);
  // The state page opens on the last 12 months; "All time" shows everything.
  const [recent, setRecent] = useState(true);
  const since = recent ? oneYearBefore(todayIst()) : null;

  const list = useIposByState(state, status, since);
  const counts = useStateCounts(null);
  const mine = counts.data?.find((c) => (c.state ?? null) === state);
  const rows = useMemo(() => flattenPages(list.data?.pages), [list.data]);
  const total = totalOf(list.data?.pages);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(({ item, index }: { item: IpoListItem; index: number }) => <IpoCard ipo={item} index={index} />, []);

  const Header = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
      <FilterChip label={t("ipoList.states.last12")} icon="time-outline" selected={recent} onPress={() => setRecent(true)} />
      <FilterChip label={t("ipoList.states.allTime")} selected={!recent} onPress={() => setRecent(false)} count={mine?.total} />
      <View style={{ width: 1, backgroundColor: colors.border, marginVertical: 6 }} />
      <FilterChip label={t("ipoList.states.anyStatus")} selected={status === null} onPress={() => setStatus(null)} />
      {STATUSES.map((s) => (
        <FilterChip key={s} label={t(`status.${s}`)} selected={status === s} onPress={() => setStatus(s)} count={!recent && mine ? mine[s] : undefined} />
      ))}
    </ScrollView>
  );

  const Footer = (
    <View style={{ paddingVertical: spacing.xl, gap: spacing.md }}>
      {isFetchingNextPage ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel={t("ipoList.home.loadingMore")} />
      ) : !hasNextPage && rows.length > 0 ? (
        <Text variant="caption" color="textFaint" align="center">
          {t("ipoList.home.allShown", { n: total ?? rows.length })}
        </Text>
      ) : null}
      <Disclaimer compact />
    </View>
  );

  let body: React.ReactNode;
  if (list.isLoading && !list.data) {
    body = (
      <View>
        {Header}
        <ListSkeleton count={5} />
      </View>
    );
  } else if (list.isError && !list.data) {
    body = isNotSetUpError(list.error) ? (
      <EmptyState icon="map-outline" title={t("ipoList.states.setupTitle")} message={t("ipoList.list.setupMsg")} />
    ) : (
      <ErrorState message={list.error instanceof Error ? list.error.message : undefined} onRetry={() => list.refetch()} />
    );
  } else {
    body = (
      <FlatList
        data={rows}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={Header}
        ListFooterComponent={Footer}
        ListEmptyComponent={<EmptyState icon="file-tray-outline" title={status ? t(`ipoList.list.empty.${status}`) : t("ipoList.list.emptyAny")} message={status ? t("ipoList.list.tryStatus") : undefined} compact />}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !isFetchingNextPage} onRefresh={() => void list.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={8}
        showsVerticalScrollIndicator={false}
      />
    );
  }

  return (
    <Screen>
      <PageHeader title={stateLabel(state, t)} subtitle={state ? t("ipoList.states.oneSub") : t("ipoList.states.oneSubUnknown")} />
      <View style={{ flex: 1 }}>{body}</View>
    </Screen>
  );
}
