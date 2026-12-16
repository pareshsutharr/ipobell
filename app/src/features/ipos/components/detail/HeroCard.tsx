import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { KeyValueRow, Section, Stat, Text } from "@/components/ui";
import { boardLabel, CompanyLogo, GainText, GmpChip, StatusBadge } from "@/features/ipos/components/IpoBits";
import { useIpoInterest } from "@/features/ipos/hooks";
import { interestLine } from "@/features/ipos/interest";
import { retailMinimum } from "@/features/ipos/lots";
import type { Ipo } from "@/features/ipos/types";
import { crore, inr, timeAgo } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** Flat hero: identity line, key numbers as a 2×2 grid, GMP / listing line. */
export function HeroCard({ ipo }: { ipo: Ipo }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const interest = interestLine(useIpoInterest(ipo.id).data, t);
  const listed = ipo.status === "listed" && ipo.listing_price !== null;
  const retailMin = retailMinimum(ipo);
  const identity = [boardLabel(ipo.board, ipo.sub_type, t), ipo.nse_symbol ?? null, ipo.bse_scrip_code ? `BSE ${ipo.bse_scrip_code}` : null, ipo.listing_on ? t("ipoDetail.hero.listingOn", { ex: ipo.listing_on }) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
      <View style={styles.head}>
        <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="h2" numberOfLines={2}>
            {ipo.display_name ?? ipo.name}
          </Text>
          <Text variant="caption" color="textMuted" style={{ marginTop: 3 }} numberOfLines={2}>
            {identity}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 10 }}>
        <StatusBadge ipo={ipo} size="sm" />
      </View>
      {interest ? (
        <View style={styles.interest} accessibilityLabel={t("ipoDetail.hero.interestA11y", { x: interest })}>
          <Ionicons name="people-outline" size={14} color={colors.textMuted} />
          <Text variant="caption" color="textMuted">
            {t("ipoDetail.hero.interest", { x: interest })}
          </Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        <View style={styles.cell}>
          <Stat label={t("ipoDetail.hero.priceRange")} value={ipo.price_band ? `₹${ipo.price_band}` : t("ipoDetail.tba")} />
        </View>
        <View style={styles.cell}>
          <Stat label={t("ipoDetail.hero.minInvest")} value={inr(retailMin?.amount ?? null)} sub={retailMin ? t(retailMin.lots === 1 ? "ipoDetail.hero.retailLot" : "ipoDetail.hero.retailLots", { lots: retailMin.lots, shares: retailMin.shares }) : t("ipoDetail.hero.retail")} />
        </View>
      </View>
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Stat label={t("ipoDetail.hero.lotSize")} value={ipo.lot_size ? t("ipoDetail.shares", { n: ipo.lot_size }) : "—"} />
        </View>
        <View style={styles.cell}>
          <Stat label={t("ipoDetail.hero.issueSize")} value={crore(ipo.issue_size_cr)} sub={ipo.sale_type ?? undefined} />
        </View>
      </View>

      {listed ? (
        <View style={[styles.grid, { marginTop: 20 }]}>
          <View style={styles.cell}>
            <Text variant="caption" color="textMuted">
              {t("ipoDetail.hero.listedAt")}
            </Text>
            <Text variant="numLg" numeric style={{ marginTop: 2 }}>
              {inr(ipo.listing_price)}
            </Text>
            <GainText value={ipo.listing_gain_percent} variant="numSm" prefix={t("ipoDetail.hero.vsIssue")} />
          </View>
          <View style={styles.cell}>
            <Text variant="caption" color="textMuted">
              {t("ipoDetail.hero.currentPrice")}
            </Text>
            <Text variant="numLg" numeric style={{ marginTop: 2 }}>
              {inr(ipo.cmp)}
            </Text>
            <GainText value={ipo.current_gain_percent} variant="numSm" prefix={t("ipoDetail.hero.vsIssue")} />
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 20 }}>
          <View style={styles.gmpRow}>
            <GmpChip gmp={ipo.gmp} gmpPercent={ipo.gmp_percent} />
            {ipo.gmp_expected_price !== null ? (
              <Text variant="caption" color="textMuted" numeric>
                {t("ipoDetail.hero.estListing", { price: inr(ipo.gmp_expected_price) })}
              </Text>
            ) : null}
          </View>
          {ipo.gmp_updated_at || ipo.gmp_kostak || (ipo.gmp_subject_to_sauda && ipo.gmp_subject_to_sauda !== "0") ? (
            <Text variant="caption" color="textFaint" style={{ marginTop: 4 }}>
              {[
                ipo.gmp_updated_at ? t("ipoDetail.hero.updated", { ago: timeAgo(ipo.gmp_updated_at) }) : null,
                ipo.gmp_kostak ? t("ipoDetail.hero.kostak", { v: ipo.gmp_kostak }) : null,
                ipo.gmp_subject_to_sauda && ipo.gmp_subject_to_sauda !== "0" ? t("ipoDetail.hero.sauda", { v: ipo.gmp_subject_to_sauda.replace(/,+/g, " / ") }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** Secondary issue facts as a plain key/value list. */
export function IssueDetailsSection({ ipo }: { ipo: Ipo }) {
  const t = useT();
  const rows: { label: string; value: string }[] = [
    ipo.issue_price !== null ? { label: t("ipoDetail.issue.price"), value: inr(ipo.issue_price) } : null,
    ipo.face_value !== null ? { label: t("ipoDetail.issue.faceValue"), value: inr(ipo.face_value) } : null,
    ipo.sale_type ? { label: t("ipoDetail.issue.type"), value: ipo.sale_type } : null,
    ipo.listing_on ? { label: t("ipoDetail.issue.listingAt"), value: ipo.listing_on } : null,
    ipo.lot_size && ipo.price_max ? { label: t("ipoDetail.issue.retailLotValue"), value: inr(ipo.lot_size * ipo.price_max) } : null,
    ipo.employee_discount ? { label: t("ipoDetail.issue.employeeDiscount"), value: ipo.employee_discount } : null,
    ipo.registrar?.name ? { label: t("ipoDetail.registrar"), value: ipo.registrar.name } : null,
  ].filter((r): r is { label: string; value: string } => r !== null);
  if (!rows.length) return null;
  return (
    <Section title={t("ipoDetail.issue.title")}>
      {rows.map((r, i) => (
        <KeyValueRow key={r.label} label={r.label} value={r.value} last={i === rows.length - 1} numeric={/₹|\d/.test(r.value)} />
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  interest: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  head: { flexDirection: "row", gap: 12, alignItems: "center" },
  grid: { flexDirection: "row", gap: 12, marginTop: 18 },
  cell: { flex: 1 },
  gmpRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
});
