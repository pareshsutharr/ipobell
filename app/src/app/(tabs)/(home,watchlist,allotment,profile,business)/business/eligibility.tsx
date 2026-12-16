// Eligibility check — NSE Emerge / BSE SME / Main Board criteria evaluated live as the owner answers.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, Chip, PressableScale, Screen, Text, type ChipTone } from "@/components/ui";
import { CheckRow, Field, NumberField, PillChoice, yesNo } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { checkEligibility, eligibilityPayload, EMPTY_ELIGIBILITY, platformName, type Count03, type EligibilityInput, type EligibilityVerdict, type PlatformResult, type TrackRecord } from "@/features/business/tools";
import { useBusinessRules } from "@/features/business/useBusinessRules";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { trackTool } from "@/lib/analytics";
import { useT, type Translate, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

// `label` is the English sent to the team in the lead message; the screen shows `key`.
const VERDICT: Record<EligibilityVerdict, { label: string; key: TranslationKey; tone: ChipTone; icon: React.ComponentProps<typeof Ionicons>["name"] }> = {
  eligible: { label: "Likely eligible", key: "businessTools.el.verdict.eligible", tone: "gain", icon: "checkmark-circle" },
  gaps: { label: "Gaps to close", key: "businessTools.el.verdict.gaps", tone: "warning", icon: "alert-circle" },
  blocked: { label: "Not eligible now", key: "businessTools.el.verdict.blocked", tone: "loss", icon: "close-circle" },
  incomplete: { label: "Answer more", key: "businessTools.el.verdict.incomplete", tone: "neutral", icon: "ellipse-outline" },
};

const countOptions = (t: Translate): { value: Count03; label: string }[] => [
  { value: 0, label: t("businessTools.el.count.none") },
  { value: 1, label: t("businessTools.el.count.n", { n: 1 }) },
  { value: 2, label: t("businessTools.el.count.n", { n: 2 }) },
  { value: 3, label: t("businessTools.el.count.all") },
];
const TRACK_VALUES: TrackRecord[] = ["lt1", "1to2", "2to3", "3plus"];
const trackOptions = (t: Translate): { value: TrackRecord; label: string }[] => TRACK_VALUES.map((value) => ({ value, label: t(`businessTools.el.track.${value}`) }));

type NumKey = "netWorthLatest" | "netWorthPrevious" | "netTangibleAssets" | "leverage" | "postIssueCapital" | "issueSize" | "ofsPortion" | "gcpAmount";

export default function EligibilityScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const YES_NO = yesNo(t);
  const COUNT_OPTIONS = countOptions(t);
  const TRACK_OPTIONS = trackOptions(t);
  const eg = (n: string) => t("businessTools.common.eg", { n });
  const [input, setInput] = useState<EligibilityInput>(EMPTY_ELIGIBILITY);
  const [text, setText] = useState<Record<NumKey, string>>({ netWorthLatest: "", netWorthPrevious: "", netTangibleAssets: "", leverage: "", postIssueCapital: "", issueSize: "", ofsPortion: "", gcpAmount: "" });
  const [expanded, setExpanded] = useState<string | null>(null);

  const rules = useBusinessRules();
  const result = useMemo(() => checkEligibility(input, rules.eligibility, t), [input, rules.eligibility, t]);
  const lastTracked = useRef<string | null>(null);
  useEffect(() => {
    trackTool("eligibility", "start");
  }, []);
  useEffect(() => {
    const incomplete = result.platforms.every((p) => p.verdict === "incomplete");
    if (incomplete) return;
    const key = `${result.recommended ?? "none"}:${result.platforms.map((p) => p.verdict).join(",")}`;
    if (key === lastTracked.current) return;
    lastTracked.current = key;
    trackTool("eligibility", "complete", { recommended: result.recommended ?? "none", verdicts: result.platforms.map((p) => `${p.key}=${p.verdict}`).join(","), blockers: result.blockers.length });
  }, [result]);
  const set = <K extends keyof EligibilityInput>(k: K, v: EligibilityInput[K]) => setInput((i) => ({ ...i, [k]: v }));
  const setNum = (k: NumKey) => (t: string, n: number | null) => {
    setText((x) => ({ ...x, [k]: t }));
    set(k, n);
  };
  const rec = result.recommended ? result.platforms.find((p) => p.key === result.recommended) : null;
  const enough = result.answered >= 8;

  return (
    <Screen>
      <PageHeader title={t("businessTools.el.title")} subtitle={t("businessTools.el.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        {/* Live verdict */}
        <Card variant={result.blockers.length ? "surface" : "primary"} style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="h3">{t("businessTools.el.standing")}</Text>
            <Text variant="caption" color="textMuted" numeric>
              {t("businessTools.el.answered", { n: result.answered, total: result.total })}
            </Text>
          </View>
          {result.platforms.map((p) => (
            <PlatformRow key={p.key} p={p} expanded={expanded === p.key} onToggle={() => setExpanded(expanded === p.key ? null : p.key)} />
          ))}
          {result.blockers.length ? (
            <Text variant="caption" color="loss">
              {t("businessTools.el.blockedNote")}
            </Text>
          ) : rec && enough ? (
            <Text variant="bodySm" color="textMuted">
              {t("businessTools.el.routePre")}{" "}
              <Text variant="bodySm" weight="semibold">
                {platformName(t, rec)}
              </Text>{" "}
              {t("businessTools.el.routePost")} {rec.failing.length ? t("businessTools.el.needWork", { n: rec.failing.length }) : t("businessTools.el.coreMet")}
            </Text>
          ) : (
            <Text variant="caption" color="textMuted">
              {t("businessTools.el.intro")}
            </Text>
          )}
        </Card>

        {/* 1. Company */}
        <Group title={t("businessTools.el.g1")}>
          <Field label={t("businessTools.el.trackLabel")} hint={t("businessTools.el.trackHint")}>
            <PillChoice options={TRACK_OPTIONS} value={input.trackRecord} onChange={(v) => set("trackRecord", v)} />
          </Field>
          <Field label={t("businessTools.el.converted")}>
            <PillChoice options={YES_NO} value={input.converted} onChange={(v) => set("converted", v)} />
          </Field>
          <Field label={t("businessTools.el.promoterChange")}>
            <PillChoice options={YES_NO} value={input.promoterChangedLastYear} onChange={(v) => set("promoterChangedLastYear", v)} />
          </Field>
        </Group>

        {/* 2. Financials */}
        <Group title={t("businessTools.el.g2")}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={t("businessTools.el.nwLatest")} style={{ flex: 1 }}>
              <NumberField value={text.netWorthLatest} onChange={setNum("netWorthLatest")} placeholder={eg("4.2")} />
            </Field>
            <Field label={t("businessTools.el.nwPrevious")} style={{ flex: 1 }}>
              <NumberField value={text.netWorthPrevious} onChange={setNum("netWorthPrevious")} placeholder={eg("3.1")} />
            </Field>
          </View>
          <Field label={t("businessTools.el.nta")}>
            <NumberField value={text.netTangibleAssets} onChange={setNum("netTangibleAssets")} placeholder={eg("5")} />
          </Field>
          <Field label={t("businessTools.el.opYears")}>
            <PillChoice options={COUNT_OPTIONS} value={input.operatingProfitYears} onChange={(v) => set("operatingProfitYears", v)} />
          </Field>
          <Field label={t("businessTools.el.opLatest")}>
            <PillChoice options={YES_NO} value={input.operatingProfitLatest} onChange={(v) => set("operatingProfitLatest", v)} />
          </Field>
          <Field label={t("businessTools.el.fcfe")}>
            <PillChoice options={COUNT_OPTIONS} value={input.fcfePositiveYears} onChange={(v) => set("fcfePositiveYears", v)} />
          </Field>
          <Field label={t("businessTools.el.leverage")} hint={t("businessTools.el.leverageHint")}>
            <NumberField value={text.leverage} onChange={setNum("leverage")} placeholder={eg("1.4")} prefix="" suffix="×" />
          </Field>
          <Field label={t("businessTools.el.finance")}>
            <PillChoice options={YES_NO} value={input.financeCompany} onChange={(v) => set("financeCompany", v)} />
          </Field>
        </Group>

        {/* 3. Proposed issue */}
        <Group title={t("businessTools.el.g3")}>
          <Field label={t("businessTools.el.capital")} hint={t("businessTools.el.capitalHint")}>
            <NumberField value={text.postIssueCapital} onChange={setNum("postIssueCapital")} placeholder={eg("12")} />
          </Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={t("businessTools.el.issueSize")} style={{ flex: 1 }}>
              <NumberField value={text.issueSize} onChange={setNum("issueSize")} placeholder={eg("20")} />
            </Field>
            <Field label={t("businessTools.el.ofs")} style={{ flex: 1 }}>
              <NumberField value={text.ofsPortion} onChange={setNum("ofsPortion")} placeholder={eg("2")} />
            </Field>
          </View>
          <Field label={t("businessTools.el.gcp")} hint={t("businessTools.el.gcpHint")}>
            <NumberField value={text.gcpAmount} onChange={setNum("gcpAmount")} placeholder={eg("2.5")} />
          </Field>
        </Group>

        {/* 4. Compliance */}
        <Group title={t("businessTools.el.g4")}>
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.rejected")} value={input.rejectedLast6m} onChange={(v) => set("rejectedLast6m", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.insolvency")} value={input.insolvency} onChange={(v) => set("insolvency", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.windingUp")} value={input.windingUp} onChange={(v) => set("windingUp", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.debenture")} value={input.debentureDefault} onChange={(v) => set("debentureDefault", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.bank")} value={input.bankDefault3y} onChange={(v) => set("bankDefault3y", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.regulatory")} value={input.regulatoryAction} onChange={(v) => set("regulatoryAction", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.director")} value={input.directorChargesheet} onChange={(v) => set("directorChargesheet", v)} />
          <YesNoRow options={YES_NO} label={t("businessTools.el.q.audited")} value={input.auditedThreeYears} onChange={(v) => set("auditedThreeYears", v)} />
        </Group>

        <LeadForm
          source="eligibility-check"
          title={t("businessTools.el.lead.title")}
          subtitle={t("businessTools.el.lead.subtitle")}
          cta={t("businessTools.el.lead.cta")}
          message={`Eligibility self-check: ${result.platforms.map((p) => `${p.name} – ${VERDICT[p.verdict].label}`).join(", ")}${rec ? `. Suggested: ${rec.name}` : ""}`}
          payload={eligibilityPayload(input, result)}
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button title={t("businessTools.el.reset")} variant="ghost" onPress={() => { setInput(EMPTY_ELIGIBILITY); setText({ netWorthLatest: "", netWorthPrevious: "", netTangibleAssets: "", leverage: "", postIssueCapital: "", issueSize: "", ofsPortion: "", gcpAmount: "" }); }} />
        </View>
        <Text variant="caption" color="textFaint">
          {t("businessTools.el.footnote")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

function PlatformRow({ p, expanded, onToggle }: { p: PlatformResult; expanded: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const v = VERDICT[p.verdict];
  const answered = p.checks.filter((c) => c.ok !== null);
  const passed = answered.filter((c) => c.ok).length;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 }}>
      <PressableScale onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.platform}>
        <Ionicons name={v.icon} size={20} color={v.tone === "neutral" ? colors.textFaint : v.tone === "gain" ? colors.gain : v.tone === "warning" ? colors.warning : colors.loss} />
        <Text variant="title" style={{ flex: 1 }}>
          {platformName(t, p)}
        </Text>
        <Chip label={t(v.key)} tone={v.tone} variant="soft" size="sm" />
        <Text variant="caption" color="textFaint" numeric>
          {passed}/{answered.length}
        </Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={colors.textFaint} />
      </PressableScale>
      {expanded ? (
        <View style={{ marginTop: 6 }}>
          {p.checks.map((c, i) => (
            <CheckRow key={c.label} ok={c.ok} label={c.label} detail={c.detail} last={i === p.checks.length - 1} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 16 }}>
      <Text variant="overline" color="textFaint">
        {title}
      </Text>
      {children}
    </View>
  );
}

function YesNoRow({ label, value, onChange, options }: { label: string; value: boolean | null; onChange: (v: boolean) => void; options: { value: boolean; label: string }[] }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="bodySm">{label}</Text>
      <PillChoice options={options} value={value} onChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  platform: { flexDirection: "row", alignItems: "center", gap: 8 },
});
