// Issue size calculator — PAT × sector P/E (+ growth premium) → market cap band → 20–30% dilution.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Button, Card, KeyValueRow, Screen, Text } from "@/components/ui";
import { Field, NumberField, OptionList } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { calcIssueSize, growthHint, sectorLabel } from "@/features/business/tools";
import { useBusinessRules } from "@/features/business/useBusinessRules";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { crore } from "@/lib/format";
import { trackTool } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function IssueSizeScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [patText, setPatText] = useState("");
  const [pat, setPat] = useState<number | null>(null);
  const [sector, setSector] = useState<string | null>(null);
  const [cagrText, setCagrText] = useState("");
  const [cagr, setCagr] = useState<number | null>(null);
  const [showSectors, setShowSectors] = useState(true);

  const rules = useBusinessRules();
  const SECTOR_PE = rules.issueSize.sectorPe;
  const result = useMemo(() => (pat !== null && sector ? calcIssueSize(pat, sector, cagr, rules.issueSize) : null), [pat, sector, cagr, rules.issueSize]);
  const float = `${rules.issueSize.dilutionLowPct}–${rules.issueSize.dilutionHighPct}%`;
  const band = `±${rules.issueSize.bandPct}%`;
  useEffect(() => {
    trackTool("issue_size", "start");
  }, []);
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => trackTool("issue_size", "complete", { pat, sector, cagr, pe: result.pe, issue_low: result.issueLow, issue_high: result.issueHigh, market_cap: result.marketCap }), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  const basePe = SECTOR_PE.find((s) => s.sector === sector)?.pe;

  return (
    <Screen>
      <PageHeader title={t("businessTools.size.title")} subtitle={t("businessTools.size.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Field label={t("businessTools.common.pat")} hint={t("businessTools.common.patHint")} required>
          <NumberField value={patText} onChange={(t, n) => { setPatText(t); setPat(n); }} placeholder={t("businessTools.common.eg", { n: "4.5" })} />
        </Field>

        <Field label={t("businessTools.common.sector")} hint={basePe ? t("businessTools.size.basePe", { pe: basePe }) : t("businessTools.size.sectorHint")} required>
          {showSectors || !sector ? (
            <OptionList options={SECTOR_PE.map((s) => ({ value: s.sector, label: sectorLabel(t, s.sector), caption: `${s.pe}× P/E` }))} value={sector} onChange={(v) => { setSector(v); setShowSectors(false); }} compact />
          ) : (
            <Button title={sectorLabel(t, sector)} iconRight="chevron-down" variant="secondary" onPress={() => setShowSectors(true)} />
          )}
        </Field>

        <Field label={t("businessTools.size.cagr")} hint={growthHint(rules.issueSize.growthTiers, t)}>
          <NumberField value={cagrText} onChange={(t, n) => { setCagrText(t); setCagr(n); }} placeholder={t("businessTools.common.eg", { n: "22" })} prefix="" suffix="%" allowNegative />
        </Field>

        {result ? (
          <Animated.View entering={FadeInDown.springify().damping(16)} style={{ gap: spacing.lg }}>
            <Card variant="primary" style={{ gap: 6 }}>
              <Text variant="overline" color="textFaint">
                {t("businessTools.size.indicative")}
              </Text>
              <Text variant="display" numeric>
                {crore(result.issueLow)} – {crore(result.issueHigh)}
              </Text>
              <Text variant="bodySm" color="textMuted">
                {t("businessTools.size.atDilution", { low: result.dilutionLow, high: result.dilutionHigh, capLow: crore(result.marketCapLow), capHigh: crore(result.marketCapHigh) })}
              </Text>
            </Card>
            <Card padding={0} style={{ paddingHorizontal: 16 }}>
              <KeyValueRow label={t("businessTools.size.sectorPe")} value={`${result.basePe}×`} />
              <KeyValueRow label={t("businessTools.size.premium")} value={result.premiumPct ? `+${result.premiumPct}%` : t("businessTools.size.none")} valueColor={result.premiumPct ? colors.gain : undefined} />
              <KeyValueRow label={t("businessTools.size.adjustedPe")} value={`${result.pe}×`} />
              <KeyValueRow label={t("businessTools.size.marketCap")} value={crore(result.marketCap)} />
              <KeyValueRow label={t("businessTools.size.band")} value={band} />
              <KeyValueRow label={t("businessTools.size.float")} value={float} last />
            </Card>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button title={t("businessTools.size.estimateCost")} icon="receipt-outline" variant="dark" onPress={() => router.push({ pathname: "/business/issue-cost", params: { size: String(Math.round(((result.issueLow + result.issueHigh) / 2) * 10) / 10) } })} />
            </View>
            <LeadForm
              source="issue-size-calculator"
              title={t("businessTools.common.realValuation")}
              subtitle={t("businessTools.size.lead.subtitle")}
              cta={t("businessTools.common.discussValuation")}
              message={`Issue Size Est: ₹${result.issueLow}–₹${result.issueHigh} Cr | Market Cap Est: ₹${result.marketCapLow}–₹${result.marketCapHigh} Cr | P/E ${result.pe}x | ${sector} | PAT ₹${pat} Cr | CAGR ${cagr ?? "n/a"}%`}
              payload={{ Industry: sector, "Latest PAT (₹ Cr)": pat, "Revenue CAGR (%)": cagr ?? "not given", "Sector P/E used": `${result.pe}x`, "Market cap estimate (₹ Cr)": `${result.marketCapLow}–${result.marketCapHigh}`, "Issue size estimate (₹ Cr)": `${result.issueLow}–${result.issueHigh}` }}
            />
          </Animated.View>
        ) : (
          <Card variant="alt" style={styles.empty}>
            <Ionicons name="calculator-outline" size={28} color={colors.textFaint} />
            <Text variant="bodySm" color="textMuted" align="center">
              {t("businessTools.size.empty")}
            </Text>
          </Card>
        )}

        <Card variant="plain" padding={0} style={{ gap: 6 }}>
          <Text variant="caption" color="textFaint">
            {t("businessTools.size.how", { float, band })}
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", gap: 10, paddingVertical: 28 },
});
