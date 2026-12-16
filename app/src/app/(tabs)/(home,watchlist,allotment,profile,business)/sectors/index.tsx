// IPOs by sector: how many IPOs each sector has and how its listed IPOs did.
// Sector is entered by the Be IPO Ready team, else chosen from the company's own description in the data feed;
// IPOs with neither are grouped under "Not specified".
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { Disclaimer, EmptyState, ErrorState, FilterChip, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { SectorBoard } from "@/features/ipos/components/SectorBoard";
import { useSectorStats } from "@/features/ipos/hooks";
import { HEAT_LEGEND, heatColor } from "@/features/ipos/sectorMap";
import { sectorHitRate, sectorToParam, SMALL_SECTOR_SAMPLE, splitSectorStats, type SectorSort, type SectorStat } from "@/features/ipos/sectors";
import { isNotSetUpError, stateLabel, statusBreakdown } from "@/features/ipos/states";
import type { Board } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { pct, times } from "@/lib/format";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useSignedColor, useTheme } from "@/lib/theme/ThemeProvider";

const SORTS: { value: SectorSort; label: TranslationKey }[] = [
  { value: "count", label: "ipoList.sectors.sortCount" },
  { value: "gain", label: "ipoList.sectors.sortGain" },
  { value: "subscription", label: "ipoList.sectors.sortSub" },
];

export default function SectorsScreen() {
  const { colors, spacing, mode } = useTheme();
  const { width } = useWindowDimensions();
  const boardWidth = Math.min(width, 560) - spacing.lg * 2;
  const signed = useSignedColor();
  const t = useT();
  const notSpecifiedLabel = stateLabel(null, t);
  const [board, setBoard] = useState<Board | null>(null);
  const [sort, setSort] = useState<SectorSort>("count");
  const stats = useSectorStats(board);
  const { sectors, notSpecified, totalIpos, withSector } = splitSectorStats(stats.data, sort);

  const open = (sector: string | null) => router.push({ pathname: "/sectors/[sector]", params: { sector: sectorToParam(sector) } });

  const renderItem = ({ item }: { item: SectorStat }) => {
    const hit = sectorHitRate(item);
    const small = item.listedWithPrice > 0 && item.listedWithPrice < SMALL_SECTOR_SAMPLE;
    return (
      <PressableScale onPress={() => open(item.sector)} accessibilityRole="button" accessibilityLabel={t("ipoList.list.nameCount", { name: item.sector ?? notSpecifiedLabel, n: item.total })} style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.rowHead}>
            <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
              {item.sector}
            </Text>
            <Text variant="caption" color="textMuted" numeric>
              {t(item.total === 1 ? "ipoList.list.ipoOne" : "ipoList.list.ipoMany", { n: item.total })}
            </Text>
          </View>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Text variant="caption" color="textFaint">
                {t("ipoList.sectors.avgGain")}
              </Text>
              <Text variant="numSm" numeric color={item.avgListingGain === null ? colors.textFaint : signed(item.avgListingGain)}>
                {pct(item.avgListingGain)}
              </Text>
            </View>
            <View style={styles.metric}>
              <Text variant="caption" color="textFaint">
                {t("ipoList.sectors.aboveIssue")}
              </Text>
              <Text variant="numSm" numeric color={hit === null ? colors.textFaint : colors.text}>
                {hit === null ? "—" : `${hit}%`}
              </Text>
            </View>
            <View style={[styles.metric, { alignItems: "flex-end" }]}>
              <Text variant="caption" color="textFaint">
                {t("ipoList.sectors.avgSub")}
              </Text>
              <Text variant="numSm" numeric color={item.avgSubscription === null ? colors.textFaint : colors.text}>
                {times(item.avgSubscription)}
              </Text>
            </View>
          </View>
          <Text variant="caption" color="textMuted" style={{ marginTop: 6 }}>
            {statusBreakdown(item, t)}
            {small ? ` · ${t("ipoList.sectors.small", { n: item.listedWithPrice })}` : ""}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </PressableScale>
    );
  };

  const Header = (
    <View style={{ paddingBottom: spacing.sm, gap: spacing.sm }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.lg }}>
        <FilterChip label={t("home.all")} selected={board === null} onPress={() => setBoard(null)} />
        <FilterChip label={t("home.sme")} selected={board === "sme"} onPress={() => setBoard("sme")} />
        <FilterChip label={t("home.mainboard")} selected={board === "mainboard"} onPress={() => setBoard("mainboard")} />
      </ScrollView>
      {/* The sector board: tap a block to open that sector */}
      {sectors.length > 0 ? (
        <View style={{ alignItems: "center", gap: 8 }}>
          <SectorBoard width={boardWidth} sectors={sectors} onPress={(s) => open(s)} />
          <View style={[styles.legend, { width: boardWidth }]}>
            {HEAT_LEGEND.map((l) => (
              <View key={l.level} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: heatColor(l.level, mode === "dark").fill }]} />
                <Text variant="caption" color="textMuted" style={{ fontSize: 10.5 }}>
                  {l.level === -1 ? t("ipoList.sectors.below0") : l.label}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color="textMuted" style={{ width: boardWidth, lineHeight: 17 }}>
            {t("ipoList.sectors.boardHelp")}
          </Text>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.lg }}>
        {SORTS.map((s) => (
          <FilterChip key={s.value} label={t(s.label)} icon={sort === s.value ? "swap-vertical-outline" : undefined} selected={sort === s.value} onPress={() => setSort(s.value)} />
        ))}
      </ScrollView>
      {totalIpos > 0 ? (
        <Text variant="caption" color="textMuted" style={{ paddingHorizontal: spacing.lg }}>
          {t("ipoList.sectors.coverage", { n: withSector, total: totalIpos })}
        </Text>
      ) : null}
    </View>
  );

  const Footer = (
    <View style={{ paddingBottom: 32 }}>
      {notSpecified ? (
        <PressableScale onPress={() => open(null)} accessibilityRole="button" accessibilityLabel={t("ipoList.list.nameCount", { name: notSpecifiedLabel, n: notSpecified.total })} style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <View style={styles.rowHead}>
              <Text variant="title" color="textMuted" style={{ flex: 1 }}>
                {notSpecifiedLabel}
              </Text>
              <Text variant="caption" color="textMuted" numeric>
                {t(notSpecified.total === 1 ? "ipoList.list.ipoOne" : "ipoList.list.ipoMany", { n: notSpecified.total })}
              </Text>
            </View>
            <Text variant="caption" color="textFaint" style={{ marginTop: 4 }}>
              {t("ipoList.sectors.unknown")}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </PressableScale>
      ) : null}
      <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: 14, lineHeight: 17 }}>
        {t("ipoList.sectors.note")}
      </Text>
      <Disclaimer compact />
    </View>
  );

  let body: React.ReactNode;
  if (stats.isLoading && !stats.data) body = <ListSkeleton count={5} />;
  else if (stats.isError && !stats.data) {
    body = isNotSetUpError(stats.error) ? (
      <EmptyState icon="pie-chart-outline" title={t("ipoList.sectors.setupTitle")} message={t("ipoList.list.setupMsg")} />
    ) : (
      <ErrorState message={stats.error instanceof Error ? stats.error.message : undefined} onRetry={() => stats.refetch()} />
    );
  } else {
    body = (
      <FlatList
        data={sectors}
        renderItem={renderItem}
        keyExtractor={(item) => item.sector ?? "none"}
        ListHeaderComponent={Header}
        ListFooterComponent={Footer}
        ListEmptyComponent={<EmptyState icon="pie-chart-outline" title={t("ipoList.sectors.none")} message={notSpecified ? t("ipoList.sectors.noneMsg", { n: notSpecified.total }) : t("ipoList.list.noMatch")} compact />}
        refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      />
    );
  }

  return (
    <Screen>
      <PageHeader title={t("ipoList.sectors.title")} subtitle={t("ipoList.sectors.subtitle")} />
      <View style={{ flex: 1 }}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  rowHead: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  metrics: { flexDirection: "row", gap: 12, marginTop: 10 },
  metric: { flex: 1 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
