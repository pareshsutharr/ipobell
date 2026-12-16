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
import { allotmentStage } from "@/features/applications/family";
import { canInvestNow } from "@/features/ipos/brokers";
import { AlertBell } from "@/features/ipos/components/AlertBell";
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
  const markerTone = useToneColors(marker ? verdictMeta(marker.verdict, t).tone : "neutral");
  // Rows from the state-wise list carry their state; other lists look it up from the shared map.
  const lookedUp = useIpoState(ipo.id);
  const state = (ipo as { state?: string | null }).state ?? lookedUp;

  const countdown = useIpoCountdown(ipo);
  const canInvest = canInvestNow(ipo, useNowMinute());
  // Bidding over, not listed yet, and the allotment is out or due today: offer the in-app allotment check.
  const stage = allotmentStage(ipo);
  const canCheckAllotment = !canInvest && ipo.status === "closed" && (stage === "out" || stage === "today");
  // in the person's language; the broker's name stays as it is
  const { label: investTitle, invest } = useInvestNow({ slug: ipo.slug, name: ipo.display_name ?? ipo.name });
  // An IPO with something coming up is a box: a white card with a thin grey outline, and a pale strip in the
  // stage's colour across its top. IPOs with nothing coming up stay plain rows.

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
      accessibilityLabel={t("ipoList.card.label", { name: ipo.name })}
      style={countdown ? [styles.box, { marginHorizontal: spacing.lg, backgroundColor: colors.surface, borderColor: colors.border }] : [styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}
    >
      {countdown ? <CountdownStrip countdown={countdown} /> : null}
      <View style={countdown ? styles.boxBody : undefined}>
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
                  {t("ipoList.card.insight")}
                </Text>
              </View>
            ) : null}
            <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
              {boardLabel(ipo.board, ipo.sub_type, t)}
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
            {countdown ? t(`status.${ipo.status}`) : statusLabel(ipo, t)}
            {ipo.status !== "upcoming" && ipo.status !== "listed" && ipo.sub_total !== null ? (
              <Text variant="caption" color="textMuted" numeric>
                {"  ·  "}
                {t("ipoList.card.subscribed", { times: times(ipo.sub_total) })}
              </Text>
            ) : null}
          </Text>
        </View>
        {ipo.status === "listed" ? (
          ipo.cmp !== null ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text variant="caption" color="textMuted" numeric>
                {t("ipoList.card.cmp", { price: inr(ipo.cmp) })}
              </Text>
              <GainText value={ipo.current_gain_percent} variant="numSm" />
            </View>
          ) : null
        ) : (
          <GmpChip gmp={ipo.gmp} gmpPercent={ipo.gmp_percent} size="sm" />
        )}
      </View>

      {/* While bids can be placed: one tap to the person's broker (or the list of brokers the first time), and a bell
          beside it that turns alerts for this IPO on or off (it is the IPO's place in the watchlist). */}
      {canInvest ? (
        <View style={styles.actions}>
          <PressableScale onPress={invest} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${investTitle}, ${ipo.display_name ?? ipo.name}`} testID={`invest-${ipo.slug}`} style={[styles.invest, { flex: 1, backgroundColor: INVEST_GREEN.to }]}>
            <Ionicons name="flash" size={15} color={INVEST_GREEN.ink} />
            <Text variant="title" color={INVEST_GREEN.ink} weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
              {investTitle}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={INVEST_GREEN.ink} />
          </PressableScale>
          <AlertBell on={watched} onPress={onStar} accessibilityLabel={`${watched ? t("card.alertsOff") : t("card.alertsOn")}, ${ipo.display_name ?? ipo.name}`} testID={`alerts-${ipo.slug}`} />
        </View>
      ) : canCheckAllotment ? (
        // Bidding is over and the allotment is out (or due today): the same place now checks the allotment in the app.
        <PressableScale
          onPress={() => {
            track("allotment_check", { slug: ipo.slug, name: ipo.display_name ?? ipo.name, where: "card" });
            router.push({ pathname: "/applications/add", params: { slug: ipo.slug } });
          }}
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel={`${t("card.checkAllotment")}, ${ipo.display_name ?? ipo.name}`}
          testID={`allotment-${ipo.slug}`}
          style={[styles.invest, { marginTop: 12, backgroundColor: colors.cta }]}
        >
          <Ionicons name="ribbon" size={15} color={colors.ctaText} />
          <Text variant="title" color={colors.ctaText} weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
            {t("card.checkAllotment")}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={colors.ctaText} />
        </PressableScale>
      ) : null}
      </View>
    </PressableScale>
  );
});

/** "Invest now" is green on both sides of the app and in light and dark mode: white letters on a deep green. */
export const INVEST_GREEN = { to: "#16A34A", ink: "#FFFFFF" } as const;

const styles = StyleSheet.create({
  row: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  box: { marginVertical: 6, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  boxBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  sub: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  star: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  metrics: { flexDirection: "row", gap: 12, marginTop: 12, paddingLeft: 54 },
  bottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 10, paddingLeft: 54 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  marker: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 5, height: 16, borderRadius: 4 },
  insightLine: { marginTop: 10, marginLeft: 54, paddingLeft: 8, borderLeftWidth: 2 },
  rating: { marginTop: 10, marginLeft: 54 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  invest: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 44, borderRadius: 12, overflow: "hidden" },
});
