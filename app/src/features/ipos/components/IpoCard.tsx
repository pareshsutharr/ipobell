// IPO list row — flat, divider-separated (Groww-style). Name kept as IpoCard for existing imports.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { memo } from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { RatingStrip } from "@/features/insights/components/RatingBox";
import { useInsightMarker } from "@/features/insights/hooks";
import { ratingVisible } from "@/features/insights/rating";
import { verdictMeta } from "@/features/insights/verdict";
import { canInvestNow } from "@/features/ipos/brokers";
import { CountdownStrip, useIpoCountdown, useNowMinute } from "@/features/ipos/components/CountdownStrip";
import { boardLabel, CompanyLogo, GainText, GmpChip, statusLabel, statusTone } from "@/features/ipos/components/IpoBits";
import { useIpoState } from "@/features/ipos/hooks";
import { useInvestNow } from "@/features/ipos/useInvestNow";
import { usePerspective } from "@/features/perspective/store";
import { retailMinimumAmount } from "@/features/ipos/lots";
import type { IpoListItem } from "@/features/ipos/types";
import { useIsWatched, useToggleWatchlist, WatchlistLimitError } from "@/features/watchlist/hooks";
import { dateRange, dateShort, inr, times } from "@/lib/format";
import { useToneColors } from "@/components/ui/Chip";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  ipo: IpoListItem;
  index?: number;
  onWatchlistLimit?: () => void;
}

function Meta({ label, value, color, align }: { label: string; value: string; color?: string; align?: "left" | "right" }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: align === "right" ? "flex-end" : "flex-start", flex: 1 }}>
      <Text variant="caption" color="textFaint">
        {label}
      </Text>
      <Text variant="numSm" color={color ?? colors.text} numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {value}
      </Text>
    </View>
  );
}

export const IpoCard = memo(function IpoCard({ ipo, onWatchlistLimit }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const watched = useIsWatched(ipo.id);
  const { toggle } = useToggleWatchlist();
  const status = useToneColors(statusTone(ipo.status));
  const business = usePerspective((s) => s.perspective) === "business";
  // The marker is looked up for everyone: investors see the star rating when the team allowed it, business owners
  // also see the INSIGHT tag and headline.
  const found = useInsightMarker(ipo.id);
  const marker = business ? found : undefined;
  const rating = ratingVisible(found?.rating, business, found?.show_to_investors);
  const markerTone = useToneColors(marker ? verdictMeta(marker.verdict).tone : "neutral");
  // Rows from the state-wise list carry their state; other lists look it up from the shared map.
  const lookedUp = useIpoState(ipo.id);
  const state = (ipo as { state?: string | null }).state ?? lookedUp;

  const countdown = useIpoCountdown(ipo);
  const canInvest = canInvestNow(ipo, useNowMinute());
  const { label: investEnglish, invest } = useInvestNow({ slug: ipo.slug, name: ipo.display_name ?? ipo.name });
  const investTitle = investEnglish.replace("Invest now", t("card.investNow")); // the broker's name stays as it is
  // An IPO with something coming up is a box: coloured header on top, and a border all round in the same colour.
  // The whole box is filled with that colour and the white body is laid inside it, so header and border are one
  // piece (a drawn border leaves a hairline gap beside the header at the rounded corners).
  const box = useToneColors(countdown?.tone ?? "neutral");

  const onStar = () => {
    track("watchlist", { action: watched ? "remove" : "add", slug: ipo.slug, name: ipo.display_name ?? ipo.name });
    toggle(ipo.id, watched).catch((e) => {
      if (e instanceof WatchlistLimitError) onWatchlistLimit?.();
    });
  };

  const dates =
    ipo.status === "listed"
      ? t("card.listedOn", { date: dateShort(ipo.listing_date) })
      : ipo.status === "closed"
        ? t("card.allotmentListing", { allotment: dateShort(ipo.allotment_date), listing: dateShort(ipo.listing_date) })
        : ipo.dates_tba
          ? t("card.datesTba")
          : dateRange(ipo.open_date, ipo.close_date);

  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: ipo.slug } })}
      accessibilityRole="button"
      accessibilityLabel={`${ipo.name} IPO`}
      style={countdown ? [styles.box, { marginHorizontal: spacing.md, backgroundColor: box.fg }] : [styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}
    >
      {countdown ? <CountdownStrip countdown={countdown} /> : null}
      <View style={countdown ? [styles.boxBody, { backgroundColor: colors.surface }] : undefined}>
      <View style={styles.top}>
        <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" numberOfLines={1}>
            {ipo.display_name ?? ipo.name}
          </Text>
          <View style={styles.sub}>
            {marker ? (
              <View style={[styles.marker, { backgroundColor: colors.brandSoft }]}>
                <Ionicons name="reader-outline" size={10} color={colors.brand} />
                <Text variant="caption" color="brand" weight="bold" style={{ fontSize: 10, lineHeight: 12 }}>
                  INSIGHT
                </Text>
              </View>
            ) : null}
            <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
              {boardLabel(ipo.board, ipo.sub_type)}
              {state ? ` · ${state}` : ""} · {dates}
            </Text>
          </View>
        </View>
        <PressableScale onPress={onStar} hitSlop={12} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={watched ? t("card.removeWatch") : t("card.addWatch")} style={styles.star}>
          <Ionicons name={watched ? "bookmark" : "bookmark-outline"} size={20} color={watched ? colors.primary : colors.textFaint} />
        </PressableScale>
      </View>

      <View style={styles.metrics}>
        {ipo.status === "listed" ? (
          <>
            <Meta label={t("card.issuePrice")} value={inr(ipo.issue_price)} />
            <Meta label={t("card.listedAt")} value={inr(ipo.listing_price)} />
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text variant="caption" color="textFaint">
                {t("card.listingGain")}
              </Text>
              <GainText value={ipo.listing_gain_percent} variant="numSm" />
            </View>
          </>
        ) : (
          <>
            <Meta label={t("card.priceBand")} value={ipo.price_band ? `₹${ipo.price_band}` : "—"} />
            <Meta label={t("card.minInvest")} value={inr(retailMinimumAmount(ipo))} />
            <Meta label={t("card.lot")} value={ipo.lot_size ? t("card.shares", { n: ipo.lot_size }) : "—"} align="right" />
          </>
        )}
      </View>

      {marker?.headline ? (
        <View style={[styles.insightLine, { borderLeftColor: markerTone.fg }]}>
          <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1, fontStyle: "italic" }}>
            {marker.headline}
          </Text>
        </View>
      ) : null}

      {rating ? <RatingStrip rating={rating} style={styles.rating} /> : null}

      <View style={styles.bottom}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <View style={[styles.dot, { backgroundColor: status.fg }]} />
          <Text variant="caption" color={status.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
            {countdown ? t(`status.${ipo.status}`) : statusLabel(ipo)}
            {ipo.status !== "upcoming" && ipo.status !== "listed" && ipo.sub_total !== null ? (
              <Text variant="caption" color="textMuted" numeric>
                {"  ·  "}
                {times(ipo.sub_total)} subscribed
              </Text>
            ) : null}
          </Text>
        </View>
        {ipo.status === "listed" ? (
          ipo.cmp !== null ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text variant="caption" color="textMuted" numeric>
                CMP {inr(ipo.cmp)}
              </Text>
              <GainText value={ipo.current_gain_percent} variant="numSm" />
            </View>
          ) : null
        ) : (
          <GmpChip gmp={ipo.gmp} gmpPercent={ipo.gmp_percent} size="sm" />
        )}
      </View>

      {/* While bids can be placed: one tap to the person's broker (or the list of brokers the first time) */}
      {canInvest ? (
        <PressableScale onPress={invest} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${investTitle}, ${ipo.display_name ?? ipo.name}`} testID={`invest-${ipo.slug}`} style={[styles.invest, { backgroundColor: colors.gain }]}>
          <Ionicons name="flash" size={14} color={colors.background} />
          <Text variant="label" color={colors.background} weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
            {investTitle}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.background} />
        </PressableScale>
      ) : null}
      </View>
    </PressableScale>
  );
});

/** Thickness of the coloured frame round a box. */
const BORDER = 1.5;

const styles = StyleSheet.create({
  row: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  box: { marginVertical: 7, borderRadius: 14, overflow: "hidden" },
  boxBody: { marginHorizontal: BORDER, marginBottom: BORDER, borderBottomLeftRadius: 14 - BORDER, borderBottomRightRadius: 14 - BORDER, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  sub: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  star: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  metrics: { flexDirection: "row", gap: 12, marginTop: 12, paddingLeft: 54 },
  bottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 10, paddingLeft: 54 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  marker: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 5, height: 16, borderRadius: 4 },
  insightLine: { marginTop: 10, marginLeft: 54, paddingLeft: 8, borderLeftWidth: 2 },
  rating: { marginTop: 10, marginLeft: 54 },
  invest: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40, borderRadius: 10, marginTop: 12 },
});
