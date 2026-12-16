// Compare my company — the owner's latest-year figures against listed IPOs in the same sector.
// Shows where each figure sits against the peers' middle half. Positions, not judgements.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, Chip, PressableScale, Screen, Text } from "@/components/ui";
import { Field, NumberField, OptionList } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { compareCompany, formatMetric, MIN_PEERS, positionLabel, type CompanyInput, type MetricComparison } from "@/features/business/peers";
import { useBusinessRules } from "@/features/business/useBusinessRules";
import { usePeers } from "@/features/business/usePeers";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { trackTool } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/store";
import { dateShort } from "@/lib/format";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const FIELDS: { key: keyof CompanyInput; label: TranslationKey | null; hint?: TranslationKey }[] = [
  { key: "revenue", label: "myBusiness.money.revenue" },
  { key: "ebitda", label: null, hint: "myBusiness.peers.ebitdaHint" },
  { key: "pat", label: "myBusiness.peers.patShort" },
  { key: "debt", label: "myBusiness.peers.totalDebt" },
  { key: "netWorth", label: "myBusiness.peers.netWorth", hint: "myBusiness.peers.netWorthHint" },
];

/** The figures typed here, kept on this phone so they are filled in next time. */
const SAVED_KEY = "ipobell.peers.figures.v1";

function tone(m: MetricComparison): "neutral" | "info" {
  return m.position === null ? "neutral" : "info";
}

export default function PeersScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ sector?: string }>();
  const rules = useBusinessRules();
  const sectors = rules.issueSize.sectorPe.map((s) => s.sector);
  const [sector, setSector] = useState<string | null>(params.sector && sectors.includes(params.sector) ? params.sector : null);
  const [showSectors, setShowSectors] = useState(!sector);
  const [texts, setTexts] = useState<Record<keyof CompanyInput, string>>({ revenue: "", ebitda: "", pat: "", debt: "", netWorth: "" });
  const [input, setInput] = useState<CompanyInput>({ revenue: null, ebitda: null, pat: null, debt: null, netWorth: null });
  // The sector given at sign-up is chosen to start with, unless the link or the person already chose one.
  const userId = useAuth((s) => s.user?.id ?? null);
  const savedSector = useOnboardingStatus(userId, "business").saved?.answers.sector;
  const [prefilled, setPrefilled] = useState(false);
  if (!prefilled && !sector && savedSector && sectors.includes(savedSector)) {
    setPrefilled(true);
    setSector(savedSector);
    setShowSectors(false);
  }
  useEffect(() => {
    void AsyncStorage.getItem(`${SAVED_KEY}:${userId ?? "none"}`)
      .then((raw) => {
        if (!raw) return;
        const s = JSON.parse(raw) as { texts: Record<keyof CompanyInput, string>; input: CompanyInput };
        setTexts(s.texts);
        setInput(s.input);
      })
      .catch(() => undefined);
  }, [userId]);
  useEffect(() => {
    if (Object.values(texts).every((v) => !v)) return;
    void AsyncStorage.setItem(`${SAVED_KEY}:${userId ?? "none"}`, JSON.stringify({ texts, input })).catch(() => undefined);
  }, [userId, texts, input]);
  const peers = usePeers(sector);
  const rows = useMemo(() => compareCompany(input, peers.data, t), [input, peers.data, t]);
  const entered = Object.values(input).filter((v) => v !== null).length;
  const peerCount = peers.data?.length ?? 0;

  useEffect(() => {
    trackTool("peers", "start");
  }, []);
  useEffect(() => {
    if (!sector || entered < 2) return;
    const timer = setTimeout(() => trackTool("peers", "complete", { sector, peers: peerCount, entered }), 1500);
    return () => clearTimeout(timer);
  }, [sector, entered, peerCount]);

  return (
    <Screen>
      <PageHeader title={t("myBusiness.peers.title")} subtitle={t("myBusiness.peers.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Field label={t("myBusiness.peers.sector")} hint={t("myBusiness.peers.sectorHint")} required>
          {showSectors || !sector ? (
            <OptionList options={sectors.map((s) => ({ value: s, label: s }))} value={sector} onChange={(v) => { setSector(v); setShowSectors(false); }} compact />
          ) : (
            <Button title={sector} iconRight="chevron-down" variant="secondary" onPress={() => setShowSectors(true)} />
          )}
        </Field>

        {sector ? (
          <>
            <Card variant="alt" style={{ gap: 4 }}>
              <Text variant="title">
                {peers.isLoading ? t("myBusiness.peers.looking") : peerCount === 0 ? t("myBusiness.peers.none") : t(peerCount === 1 ? "myBusiness.peers.countOne" : "myBusiness.peers.countMany", { n: peerCount, sector })}
              </Text>
              <Text variant="caption" color="textMuted">
                {peerCount === 0 && !peers.isLoading
                  ? t("myBusiness.peers.noIpo")
                  : peerCount < MIN_PEERS
                    ? t("myBusiness.peers.atLeast", { n: MIN_PEERS })
                    : t("myBusiness.peers.figuresNote")}
              </Text>
            </Card>

            <View style={{ gap: spacing.md }}>
              <Text variant="h3">{t("myBusiness.peers.latestYear")}</Text>
              {FIELDS.map((f) => (
                <Field key={f.key} label={f.label ? t(f.label) : "EBITDA"} hint={f.hint ? t(f.hint) : undefined}>
                  <NumberField value={texts[f.key]} onChange={(text, n) => { setTexts((x) => ({ ...x, [f.key]: text })); setInput((x) => ({ ...x, [f.key]: n })); }} placeholder={t("myBusiness.eg", { n: 25 })} allowNegative={f.key === "pat" || f.key === "ebitda"} />
                </Field>
              ))}
            </View>

            {entered > 0 ? (
              <Card padding={0}>
                {rows.map((m, i) => (
                  <View key={m.key} style={[styles.metric, i < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                    <View style={styles.metricHead}>
                      <Text variant="title" style={{ flex: 1 }}>
                        {m.label}
                      </Text>
                      <Chip label={positionLabel(m, t)} tone={tone(m)} size="sm" variant="soft" />
                    </View>
                    <View style={styles.metricRow}>
                      <View style={{ flex: 1 }}>
                        <Text variant="caption" color="textFaint">
                          {t("myBusiness.peers.you")}
                        </Text>
                        <Text variant="numMd" numeric>
                          {formatMetric(m.yours, m.unit)}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text variant="caption" color="textFaint">
                          {t("myBusiness.peers.median")}
                        </Text>
                        <Text variant="numMd" numeric color={m.peers.median === null ? "textFaint" : "text"}>
                          {formatMetric(m.peers.median, m.unit)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, alignItems: "flex-end" }}>
                        <Text variant="caption" color="textFaint">
                          {t("myBusiness.peers.middle")}
                        </Text>
                        <Text variant="numSm" numeric color={m.peers.low === null ? "textFaint" : "text"}>
                          {m.peers.n >= MIN_PEERS ? `${formatMetric(m.peers.low, m.unit)} – ${formatMetric(m.peers.high, m.unit)}` : "—"}
                        </Text>
                      </View>
                    </View>
                    {m.lowerIsLighter && m.position ? (
                      <Text variant="caption" color="textMuted" style={{ marginTop: 6 }}>
                        {m.position === "below" ? t("myBusiness.peers.lessDebt") : m.position === "above" ? t("myBusiness.peers.moreDebt") : t("myBusiness.peers.similarDebt")}
                      </Text>
                    ) : null}
                    {m.key === "ebitda_margin" ? (
                      <Text variant="caption" color="textFaint" style={{ marginTop: 6 }}>
                        {t("myBusiness.peers.noEbitda")}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </Card>
            ) : null}

            {peerCount > 0 ? (
              <View style={{ gap: 8 }}>
                <Text variant="h3">{t("myBusiness.peers.list")}</Text>
                <Card padding={0}>
                  {(peers.data ?? []).slice(0, 12).map((p, i, arr) => (
                    <PressableScale key={p.slug} onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: p.slug } })} accessibilityRole="button" style={[styles.peer, i < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text variant="bodySm" numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text variant="caption" color="textFaint" numberOfLines={1}>
                          {p.board === "sme" ? t("home.sme") : t("home.mainboard")}
                          {p.listingDate ? ` · ${t("ipoList.stats.listedOn", { date: dateShort(p.listingDate) })}` : ` · ${p.status}`}
                          {p.revenue !== null ? t("myBusiness.peers.revenue", { amount: `₹${p.revenue.toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr` }) : ""}
                        </Text>
                      </View>
                      <Text variant="caption" color="textMuted" numeric>
                        {p.pe !== null ? `P/E ${p.pe}×` : ""}
                      </Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
                    </PressableScale>
                  ))}
                </Card>
                {peerCount > 12 ? (
                  <Text variant="caption" color="textFaint">
                    {t("myBusiness.peers.showing", { n: peerCount })}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <LeadForm
              source="business-hub"
              tool="peers"
              title={t("myBusiness.peers.leadTitle")}
              subtitle={t("myBusiness.peers.leadSub")}
              cta={t("myBusiness.peers.leadCta")}
              message={`Compare my company | ${sector} | ${peerCount} peers | Revenue ₹${input.revenue ?? "n/a"} Cr, PAT ₹${input.pat ?? "n/a"} Cr, Debt ₹${input.debt ?? "n/a"} Cr`}
              payload={{ Tool: "Compare my company", Industry: sector, "Peers found": peerCount, "Revenue (₹ Cr)": input.revenue ?? "not given", "EBITDA (₹ Cr)": input.ebitda ?? "not given", "PAT (₹ Cr)": input.pat ?? "not given", "Debt (₹ Cr)": input.debt ?? "not given", "Net worth (₹ Cr)": input.netWorth ?? "not given" }}
            />
          </>
        ) : null}

        <Card variant="plain" padding={0} style={{ gap: 6 }}>
          <Text variant="caption" color="textFaint">
            {t("myBusiness.peers.how")}
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  metric: { paddingHorizontal: 16, paddingVertical: 14 },
  metricHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  metricRow: { flexDirection: "row", gap: 12 },
  peer: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
});
