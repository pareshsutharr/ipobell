// Valuation range — two simple yardsticks side by side: the firm's sector multiple, and what listed peers in the
// same sector trade at. Arithmetic on reported figures, not a valuation.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Button, Card, KeyValueRow, Screen, Text } from "@/components/ui";
import { Field, NumberField, OptionList } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { MIN_PEERS, valuationRange } from "@/features/business/peers";
import { sectorLabel } from "@/features/business/tools";
import { useBusinessRules } from "@/features/business/useBusinessRules";
import { usePeers } from "@/features/business/usePeers";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { trackTool } from "@/lib/analytics";
import { crore } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function ValuationScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [patText, setPatText] = useState("");
  const [pat, setPat] = useState<number | null>(null);
  const [sector, setSector] = useState<string | null>(null);
  const [showSectors, setShowSectors] = useState(true);
  const rules = useBusinessRules();
  const peers = usePeers(sector);
  const result = useMemo(() => valuationRange(pat, sector, rules.issueSize, peers.data), [pat, sector, rules.issueSize, peers.data]);

  useEffect(() => {
    trackTool("valuation", "start");
  }, []);
  useEffect(() => {
    if (!result?.byRule) return;
    const t = setTimeout(() => trackTool("valuation", "complete", { pat, sector, rule_low: result.byRule?.low, rule_high: result.byRule?.high, peer_low: result.byPeers?.low, peer_high: result.byPeers?.high, peers: result.peersWithPe }), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const band = `±${rules.issueSize.bandPct}%`;
  const headline = result?.overlap ?? (result?.byRule ? { low: result.byRule.low, high: result.byRule.high } : null);

  return (
    <Screen>
      <PageHeader title={t("businessTools.val.title")} subtitle={t("businessTools.val.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Field label={t("businessTools.common.pat")} hint={t("businessTools.common.patHint")} required>
          <NumberField value={patText} onChange={(t, n) => { setPatText(t); setPat(n); }} placeholder={t("businessTools.common.eg", { n: "4.5" })} />
        </Field>

        <Field label={t("businessTools.common.sector")} hint={t("businessTools.val.sectorHint")} required>
          {showSectors || !sector ? (
            <OptionList options={rules.issueSize.sectorPe.map((s) => ({ value: s.sector, label: sectorLabel(t, s.sector), caption: `${s.pe}× P/E` }))} value={sector} onChange={(v) => { setSector(v); setShowSectors(false); }} compact />
          ) : (
            <Button title={sectorLabel(t, sector)} iconRight="chevron-down" variant="secondary" onPress={() => setShowSectors(true)} />
          )}
        </Field>

        {result && headline ? (
          <Animated.View entering={FadeInDown.springify().damping(16)} style={{ gap: spacing.lg }}>
            <Card variant="primary" style={{ gap: 6 }}>
              <Text variant="overline" color="textFaint">
                {result.overlap ? t("businessTools.val.agree") : t("businessTools.val.indicative")}
              </Text>
              <Text variant="display" numeric>
                {crore(headline.low)} – {crore(headline.high)}
              </Text>
              <Text variant="bodySm" color="textMuted">
                {result.overlap
                  ? t("businessTools.val.same")
                  : result.byPeers
                    ? t("businessTools.val.different")
                    : t("businessTools.val.ruleOnly")}
              </Text>
            </Card>

            {result.byRule ? (
              <Card padding={0} style={{ paddingHorizontal: 16 }}>
                <View style={styles.method}>
                  <Text variant="title">{t("businessTools.val.m1")}</Text>
                  <Text variant="caption" color="textMuted">
                    {t("businessTools.val.m1Sub", { band })}
                  </Text>
                </View>
                <KeyValueRow label={t("businessTools.val.range")} value={`${crore(result.byRule.low)} – ${crore(result.byRule.high)}`} />
                <KeyValueRow label={t("businessTools.val.peUsed")} value={`${result.byRule.multipleLow}× – ${result.byRule.multipleHigh}×`} last />
              </Card>
            ) : null}

            <Card padding={0} style={{ paddingHorizontal: 16 }}>
              <View style={styles.method}>
                <Text variant="title">{t("businessTools.val.m2")}</Text>
                <Text variant="caption" color="textMuted">
                  {t("businessTools.val.m2Sub", { sector: sector ? sectorLabel(t, sector) : "" })}
                </Text>
              </View>
              {result.byPeers ? (
                <>
                  <KeyValueRow label={t("businessTools.val.range")} value={`${crore(result.byPeers.low)} – ${crore(result.byPeers.high)}`} />
                  <KeyValueRow label={t("businessTools.val.peerPe")} value={`${result.byPeers.multipleLow}× – ${result.byPeers.multipleHigh}×`} />
                  <KeyValueRow label={t("businessTools.val.peersWith")} value={t("businessTools.val.peersOf", { n: result.peersWithPe, total: result.peerCount })} last />
                </>
              ) : (
                <Text variant="bodySm" color="textMuted" style={{ paddingVertical: 14 }}>
                  {peers.isLoading
                    ? t("businessTools.val.loading")
                    : result.peerCount === 0
                      ? t("businessTools.val.noPeers")
                      : t(result.peersWithPe === 1 ? "businessTools.val.fewOne" : "businessTools.val.fewMany", { n: result.peersWithPe, min: MIN_PEERS })}
                </Text>
              )}
            </Card>

            <Button title={t("businessTools.val.compare")} icon="git-compare-outline" variant="dark" onPress={() => router.push({ pathname: "/business/peers", params: { sector: sector ?? "" } })} fullWidth />

            <LeadForm
              source="business-hub"
              tool="valuation"
              title={t("businessTools.common.realValuation")}
              subtitle={t("businessTools.val.lead.subtitle")}
              cta={t("businessTools.common.discussValuation")}
              message={`Valuation range tool | ${sector} | PAT ₹${pat} Cr | Sector multiple: ₹${result.byRule?.low ?? "n/a"}–₹${result.byRule?.high ?? "n/a"} Cr | Peers: ${result.byPeers ? `₹${result.byPeers.low}–₹${result.byPeers.high} Cr` : "not enough peers"}`}
              payload={{ Tool: "Valuation range", Industry: sector, "Latest PAT (₹ Cr)": pat, "Sector multiple range (₹ Cr)": result.byRule ? `${result.byRule.low}–${result.byRule.high}` : "n/a", "Peer range (₹ Cr)": result.byPeers ? `${result.byPeers.low}–${result.byPeers.high}` : "not enough peers", "Peers with P/E": `${result.peersWithPe} of ${result.peerCount}` }}
            />
          </Animated.View>
        ) : (
          <Card variant="alt" style={styles.empty}>
            <Ionicons name="pie-chart-outline" size={28} color={colors.textFaint} />
            <Text variant="bodySm" color="textMuted" align="center">
              {pat !== null && pat <= 0 ? t("businessTools.val.loss") : t("businessTools.val.empty")}
            </Text>
          </Card>
        )}

        <Card variant="plain" padding={0} style={{ gap: 6 }}>
          <Text variant="caption" color="textFaint">
            {t("businessTools.val.how", { band })}
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", gap: 10, paddingVertical: 28 },
  method: { paddingTop: 14, paddingBottom: 6, gap: 2 },
});
