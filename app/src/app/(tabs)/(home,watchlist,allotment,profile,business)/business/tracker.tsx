// Business financial tracker: the owner enters the company's figures once a quarter and sees the trend,
// the last twelve months and what has not been entered yet. Rows are saved to the account and are private
// to the owner; the advisory team sees a summary only if the owner books a call from here.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, Chip, ErrorState, KeyValueRow, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { Field, NumberField } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import {
  buildSummary,
  chartBars,
  ENTRY_PROBLEM_KEY,
  entryProblem,
  quarterChoices,
  quarterLabel,
  quarterMonths,
  sameQuarter,
  toEntry,
  TRACKER_YEARS_BACK,
  trackerMessage,
  trackerPayload,
  type EntryInput,
  type QuarterEntry,
  type QuarterRef,
} from "@/features/business/tracker";
import { TrackerError, useDeleteQuarter, useQuarters, useSaveQuarter } from "@/features/business/trackerApi";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { trackTool } from "@/lib/analytics";
import { useUserId } from "@/lib/auth/hooks";
import { crore, pct, todayIST } from "@/lib/format";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const CHART_HEIGHT = 96;

/** Why saving or loading failed, as words for the owner. */
const FAILURE_KEY: Record<string, TranslationKey> = {
  not_set_up: "myBusiness.tracker.f.notSetUp",
  signed_out: "myBusiness.tracker.f.signedOut",
  offline: "myBusiness.tracker.f.offline",
  failed: "myBusiness.tracker.f.failed",
};
const failureKey = (reason: string): TranslationKey => FAILURE_KEY[reason] ?? FAILURE_KEY.failed;

interface Draft {
  quarter: QuarterRef | null;
  revenue: string;
  pat: string;
  ebitda: string;
  netWorth: string;
  debt: string;
}

const EMPTY_DRAFT: Draft = { quarter: null, revenue: "", pat: "", ebitda: "", netWorth: "", debt: "" };

const num = (t: string): number | null => {
  if (t === "" || t === "-" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const text = (n: number | null): string => (n === null ? "" : String(n));

function draftOf(e: QuarterEntry): Draft {
  return { quarter: { fy: e.fy, quarter: e.quarter }, revenue: text(e.revenue), pat: text(e.pat), ebitda: text(e.ebitda), netWorth: text(e.netWorth), debt: text(e.debt) };
}

function inputOf(d: Draft): EntryInput {
  return { quarter: d.quarter, revenue: num(d.revenue), pat: num(d.pat), ebitda: num(d.ebitda), netWorth: num(d.netWorth), debt: num(d.debt) };
}

export default function TrackerScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const userId = useUserId();
  const today = todayIST();
  const query = useQuarters();
  const save = useSaveQuarter();
  const remove = useDeleteQuarter();

  const entries = useMemo(() => query.data ?? [], [query.data]);
  const summary = useMemo(() => buildSummary(entries, today), [entries, today]);
  const choices = useMemo(() => quarterChoices(today, entries), [today, entries]);
  const bars = useMemo(() => chartBars(entries), [entries]);

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    trackTool("tracker", "start");
  }, []);

  const set = (k: keyof Omit<Draft, "quarter">) => (t: string) => {
    setProblem(null);
    setDraft((d) => ({ ...d, [k]: t }));
  };

  const startNew = (q: QuarterRef | null) => {
    const existing = q ? entries.find((e) => sameQuarter(e, q)) : undefined;
    setDraft(existing ? draftOf(existing) : { ...EMPTY_DRAFT, quarter: q });
    setProblem(null);
    setOpen(true);
  };

  const pickQuarter = (q: QuarterRef) => {
    const existing = entries.find((e) => sameQuarter(e, q));
    setProblem(null);
    setDraft((d) => (existing ? draftOf(existing) : { ...d, quarter: q }));
  };

  const onSave = async () => {
    const input = inputOf(draft);
    const p = entryProblem(input, today);
    if (p) {
      setProblem(t(ENTRY_PROBLEM_KEY[p], { years: TRACKER_YEARS_BACK }));
      return;
    }
    try {
      const entry = toEntry(input);
      await save.mutateAsync(entry);
      trackTool("tracker", "complete", { quarters: entries.some((e) => sameQuarter(e, entry)) ? entries.length : entries.length + 1 });
      setOpen(false);
      setDraft(EMPTY_DRAFT);
    } catch (e) {
      setProblem(t(failureKey(e instanceof TrackerError ? e.reason : "failed")));
    }
  };

  const onDelete = (e: QuarterEntry) => {
    Alert.alert(t("myBusiness.tracker.deleteTitle", { quarter: quarterLabel(e) }), t("myBusiness.tracker.deleteBody"), [
      { text: t("myBusiness.cancel"), style: "cancel" },
      {
        text: t("myBusiness.delete"),
        style: "destructive",
        onPress: () => {
          remove.mutate(e, { onError: (err) => Alert.alert(t("myBusiness.tracker.cannotDelete"), t(failureKey(err instanceof TrackerError ? err.reason : "failed"))) });
        },
      },
    ]);
  };

  const loadFailure = query.error instanceof TrackerError ? query.error.reason : query.error ? "failed" : null;
  const editing = draft.quarter ? entries.some((e) => sameQuarter(e, draft.quarter as QuarterRef)) : false;
  const growthColor = (n: number | null) => (n === null ? undefined : n >= 0 ? colors.gain : colors.loss);

  return (
    <Screen>
      <PageHeader title={t("myBusiness.tracker.title")} subtitle={t("myBusiness.tracker.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Card variant="alt" style={{ gap: 6 }}>
          <Text variant="title">{t("myBusiness.tracker.once")}</Text>
          <Text variant="bodySm" color="textMuted">
            {t("myBusiness.tracker.intro")}
          </Text>
        </Card>

        {!userId ? (
          <Card style={{ gap: 10 }}>
            <Text variant="bodySm" color="textMuted">
              {t("myBusiness.tracker.signInNote")}
            </Text>
            <Button title={t("myBusiness.tracker.signIn")} icon="log-in-outline" onPress={() => router.push("/sign-in")} />
          </Card>
        ) : query.isLoading ? (
          <ListSkeleton />
        ) : loadFailure ? (
          <ErrorState message={t(failureKey(loadFailure))} onRetry={() => query.refetch()} />
        ) : (
          <>
            {summary.due ? (
              <Card variant="primary" style={{ gap: 8 }}>
                <Text variant="overline" color="textFaint">
                  {t("myBusiness.tracker.dueNow")}
                </Text>
                <Text variant="h3">{quarterLabel(summary.due)}</Text>
                <Text variant="bodySm" color="textMuted">
                  {t("myBusiness.tracker.ended", { months: quarterMonths(summary.due, t) })}
                </Text>
                <Button title={t("myBusiness.tracker.add", { quarter: quarterLabel(summary.due) })} icon="add-outline" onPress={() => startNew(summary.due)} testID="tracker-add-due" />
              </Card>
            ) : null}

            {open ? (
              <Card style={{ gap: spacing.lg }}>
                <Text variant="h3">{editing ? t("myBusiness.tracker.editQuarter") : t("myBusiness.tracker.addQuarter")}</Text>
                <Field label={t("myBusiness.tracker.quarter")} hint={draft.quarter ? quarterMonths(draft.quarter, t) : t("myBusiness.tracker.onlyFinished")} required>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {choices.map((c) => {
                      const selected = draft.quarter ? sameQuarter(draft.quarter, c) : false;
                      return (
                        <PressableScale
                          key={c.label}
                          onPress={() => pickQuarter(c)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${c.label}, ${quarterMonths(c, t)}${c.filled ? t("myBusiness.tracker.alreadyEntered") : ""}`}
                          style={[styles.pill, { borderRadius: radius.md, borderColor: selected ? colors.text : colors.border, backgroundColor: selected ? colors.surfaceAlt : colors.surface }]}
                        >
                          <Text variant={selected ? "title" : "bodySm"}>{c.label}</Text>
                          {c.filled ? <Ionicons name="checkmark-circle" size={14} color={colors.gain} /> : null}
                        </PressableScale>
                      );
                    })}
                  </ScrollView>
                </Field>
                <Field label={t("myBusiness.tracker.revenueQuarter")} required>
                  <NumberField value={draft.revenue} onChange={set("revenue")} placeholder={t("myBusiness.eg", { n: 12.5 })} testID="tracker-revenue" />
                </Field>
                <Field label={t("myBusiness.peers.patShort")} hint={t("myBusiness.tracker.lossHint")} required>
                  <NumberField value={draft.pat} onChange={set("pat")} placeholder={t("myBusiness.eg", { n: 1.2 })} allowNegative testID="tracker-pat" />
                </Field>
                <Field label={t("myBusiness.tracker.ebitdaOptional")}>
                  <NumberField value={draft.ebitda} onChange={set("ebitda")} placeholder={t("myBusiness.eg", { n: 2.1 })} allowNegative />
                </Field>
                <Field label={t("myBusiness.tracker.netWorth")}>
                  <NumberField value={draft.netWorth} onChange={set("netWorth")} placeholder={t("myBusiness.eg", { n: 18 })} allowNegative />
                </Field>
                <Field label={t("myBusiness.tracker.borrowings")} hint={t("myBusiness.tracker.borrowingsHint")}>
                  <NumberField value={draft.debt} onChange={set("debt")} placeholder={t("myBusiness.eg", { n: 6 })} />
                </Field>
                {problem ? (
                  <Text variant="bodySm" color="loss" accessibilityLiveRegion="polite">
                    {problem}
                  </Text>
                ) : null}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button title={editing ? t("myBusiness.tracker.saveChanges") : t("myBusiness.tracker.saveQuarter")} icon="save-outline" loading={save.isPending} onPress={onSave} testID="tracker-save" />
                  <Button title={t("myBusiness.cancel")} variant="secondary" onPress={() => setOpen(false)} />
                </View>
              </Card>
            ) : (
              <Button title={entries.length ? t("myBusiness.tracker.addOrEdit") : t("myBusiness.tracker.addFirst")} icon="add-outline" variant={summary.due ? "secondary" : "primary"} onPress={() => startNew(null)} testID="tracker-add" />
            )}

            {summary.latest ? (
              <>
                <Card style={{ gap: 12 }}>
                  <Text variant="overline" color="textFaint">
                    {t("myBusiness.tracker.byQuarter")}
                  </Text>
                  <View style={styles.chart} accessible accessibilityLabel={t("myBusiness.tracker.chartA11y", { n: bars.length })}>
                    {bars.map((b) => (
                      <View key={b.label} style={styles.barCol}>
                        <View style={styles.barPair}>
                          <View style={{ width: 10, height: Math.max(2, b.revenueHeight * CHART_HEIGHT), backgroundColor: colors.brand, borderRadius: 3 }} />
                          <View style={{ width: 10, height: Math.max(2, b.patHeight * CHART_HEIGHT), backgroundColor: b.loss ? colors.loss : colors.gain, borderRadius: 3 }} />
                        </View>
                        <Text variant="caption" color="textFaint" numberOfLines={1}>
                          {b.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: "row", gap: 14, flexWrap: "wrap" }}>
                    <Legend color={colors.brand} label={t("myBusiness.money.revenue")} />
                    <Legend color={colors.gain} label={t("myBusiness.tracker.profit")} />
                    <Legend color={colors.loss} label={t("myBusiness.tracker.loss")} />
                  </View>
                </Card>

                <Card padding={0} style={{ paddingHorizontal: 16 }}>
                  <View style={{ paddingTop: 14, gap: 2 }}>
                    <Text variant="overline" color="textFaint">
                      {t("myBusiness.tracker.latest")}
                    </Text>
                    <Text variant="h3">{quarterLabel(summary.latest)}</Text>
                  </View>
                  <KeyValueRow label={t("myBusiness.money.revenue")} value={crore(summary.latest.revenue)} />
                  <KeyValueRow label={t("myBusiness.peers.pat")} value={crore(summary.latest.pat)} valueColor={summary.latest.pat < 0 ? colors.loss : undefined} />
                  <KeyValueRow label={t("myBusiness.tracker.qoq")} value={pct(summary.revenueQoQ, { decimals: 1 })} valueColor={growthColor(summary.revenueQoQ)} />
                  <KeyValueRow label={t("myBusiness.tracker.yoy")} value={pct(summary.revenueYoY, { decimals: 1 })} valueColor={growthColor(summary.revenueYoY)} />
                  <KeyValueRow label={t("myBusiness.tracker.patYoy")} value={pct(summary.patYoY, { decimals: 1 })} valueColor={growthColor(summary.patYoY)} />
                  <KeyValueRow label={t("myBusiness.peers.patMargin")} value={pct(summary.patMarginPct, { sign: false, decimals: 1 })} />
                  <KeyValueRow label={t("myBusiness.peers.ebitdaMargin")} value={pct(summary.ebitdaMarginPct, { sign: false, decimals: 1 })} />
                  <KeyValueRow label={t("myBusiness.tracker.debtEquity")} value={summary.debtToEquity === null ? "—" : `${summary.debtToEquity}x`} last />
                </Card>

                <Card variant={summary.trailing ? "primary" : "alt"} style={{ gap: 6 }}>
                  <Text variant="overline" color="textFaint">
                    {t("myBusiness.tracker.ttm")}
                  </Text>
                  {summary.trailing ? (
                    <>
                      <Text variant="display" numeric>
                        {crore(summary.trailing.revenue)}
                      </Text>
                      <Text variant="bodySm" color="textMuted">
                        {t("myBusiness.tracker.ttmText", {
                          pat: crore(summary.trailing.pat),
                          margin: summary.trailing.patMarginPct !== null ? t("myBusiness.tracker.ttmMargin", { pct: pct(summary.trailing.patMarginPct, { sign: false, decimals: 1 }) }) : "",
                        })}
                        {summary.trailingRevenueGrowth !== null ? t("myBusiness.tracker.ttmGrowth", { pct: pct(summary.trailingRevenueGrowth, { decimals: 1 }) }) : ""}
                      </Text>
                      <Button title={t("myBusiness.tracker.checkEligibility")} icon="git-compare-outline" variant="dark" onPress={() => router.push("/business/eligibility")} style={{ marginTop: 6 }} />
                    </>
                  ) : (
                    <Text variant="bodySm" color="textMuted">
                      {t("myBusiness.tracker.fourInRow", { n: summary.streak })}
                    </Text>
                  )}
                </Card>

                {summary.missing.length ? (
                  <Card style={{ gap: 10 }}>
                    <Text variant="title">{t("myBusiness.tracker.missing")}</Text>
                    <Text variant="bodySm" color="textMuted">
                      {t("myBusiness.tracker.missingNote")}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {summary.missing.map((q) => (
                        <PressableScale key={quarterLabel(q)} onPress={() => startNew(q)} accessibilityRole="button" accessibilityLabel={t("myBusiness.tracker.add", { quarter: quarterLabel(q) })}>
                          <Chip label={quarterLabel(q)} tone="warning" icon="add" variant="soft" />
                        </PressableScale>
                      ))}
                    </View>
                  </Card>
                ) : null}

                <Card padding={0}>
                  <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
                    <Text variant="overline" color="textFaint">
                      {t("myBusiness.tracker.all")}
                    </Text>
                  </View>
                  {[...entries].reverse().map((e, i, list) => (
                    <View key={quarterLabel(e)} style={[styles.row, i < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                      <PressableScale onPress={() => startNew(e)} accessibilityRole="button" accessibilityLabel={t("myBusiness.tracker.edit", { quarter: quarterLabel(e) })} style={{ flex: 1 }} scaleTo={0.99}>
                        <Text variant="title">{quarterLabel(e)}</Text>
                        <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                          {t("myBusiness.tracker.row", { revenue: crore(e.revenue), pat: crore(e.pat) })}
                        </Text>
                      </PressableScale>
                      <PressableScale onPress={() => onDelete(e)} accessibilityRole="button" accessibilityLabel={t("myBusiness.tracker.delete", { quarter: quarterLabel(e) })} hitSlop={10}>
                        <Ionicons name="trash-outline" size={18} color={colors.textFaint} />
                      </PressableScale>
                    </View>
                  ))}
                </Card>

                <LeadForm
                  source="business-hub"
                  tool="tracker"
                  title={t("myBusiness.tracker.leadTitle")}
                  subtitle={t("myBusiness.tracker.leadSub")}
                  cta={t("myBusiness.tracker.leadCta")}
                  message={trackerMessage(summary)}
                  payload={trackerPayload(entries, summary)}
                />
              </>
            ) : null}
          </>
        )}

        <Text variant="caption" color="textFaint">
          {t("myBusiness.tracker.foot")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: CHART_HEIGHT + 22 },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  barPair: { flexDirection: "row", alignItems: "flex-end", gap: 3, height: CHART_HEIGHT },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});
