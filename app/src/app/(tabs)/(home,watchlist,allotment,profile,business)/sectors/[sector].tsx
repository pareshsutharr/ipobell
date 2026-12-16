// IPOs of one sector (or the "Not specified" group), loaded a page at a time, with a status filter.
import { useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View } from "react-native";

import { Disclaimer, EmptyState, ErrorState, FilterChip, ListSkeleton, Screen, Text } from "@/components/ui";
import { IpoCard } from "@/features/ipos/components/IpoCard";
import { useIposBySector, useSectorStats } from "@/features/ipos/hooks";
import { flattenPages, totalOf } from "@/features/ipos/paging";
import { isNotSetUpError, paramToState, stateLabel } from "@/features/ipos/states";
import type { IpoListItem, IpoStatus } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const STATUSES: IpoStatus[] = ["open", "upcoming", "closed", "listed"];

export default function SectorIposScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ sector: string }>();
  const sector = paramToState(params.sector);
  const [status, setStatus] = useState<IpoStatus | null>(null);

  const list = useIposBySector(sector, status);
  const counts = useSectorStats(null);
  const mine = counts.data?.find((c) => (c.sector ?? null) === sector);
  const rows = useMemo(() => flattenPages(list.data?.pages), [list.data]);
  const total = totalOf(list.data?.pages);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(({ item, index }: { item: IpoListItem; index: number }) => <IpoCard ipo={item} index={index} />, []);

  const Header = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
      <FilterChip label={t("home.all")} selected={status === null} onPress={() => setStatus(null)} count={mine?.total} />
      {STATUSES.map((s) => (
        <FilterChip key={s} label={t(`status.${s}`)} selected={status === s} onPress={() => setStatus(s)} count={mine ? mine[s] : undefined} />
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
      <EmptyState icon="pie-chart-outline" title={t("ipoList.sectors.setupTitle")} message={t("ipoList.list.setupMsg")} />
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
      <PageHeader title={stateLabel(sector, t)} subtitle={sector ? t("ipoList.sectors.oneSub") : t("ipoList.sectors.oneSubUnknown")} />
      <View style={{ flex: 1 }}>{body}</View>
    </Screen>
  );
}
