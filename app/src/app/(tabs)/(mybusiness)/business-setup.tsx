// The questions behind the dashboard: industry, kind of business, then one topic to a screen ("Your beds",
// "Your money"), a check of all answers, and the offer to add the month before. Also how a month is edited
// (`edit=1` opens straight on the check).
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { cleanName } from "@/features/business/companies";
import { OptionList, TextField } from "@/features/business/components/Fields";
import { useIndustryColors } from "@/features/business/components/DashboardParts";
import { LogoPicker } from "@/features/business/components/LogoPicker";
import { FigureField, type Typed } from "@/features/business/components/FigureField";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { industryOf, KPI_INDUSTRIES } from "@/features/business/industries";
import { CAPACITY, capacityUse, carriedForward, figuresProblem, GROUPS, KPI_SETS, monthKey, monthLabel, QUESTIONS, say, shiftMonth, type Figures } from "@/features/business/kpi";
import { readBack } from "@/features/business/owner";
import { addCompany, saveFigures, saveSelection, useKpiData } from "@/features/business/useKpi";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const ABOUT: Record<string, string> = {
  healthcare: "Beds, patients, billing",
  hotels: "Rooms, rates, bookings",
  manufacturing: "Output, quality, delivery",
  retail: "Sales, stock, returns",
  it: "Clients, recurring income",
};

type Stage = "name" | "industry" | "category" | "questions" | "review" | "before";

export default function DashboardSetupScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ month?: string; edit?: string; add?: string; industry?: string }>();
  const asked = industryOf(params.industry)?.value ?? null;
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const kpi = useKpiData();
  const ready = kpi.ready;
  // while another company is being added, nothing of the one on screen carries over
  const adding = Boolean(params.add);
  const selection = adding ? null : kpi.selection;
  const months = adding ? {} : kpi.months;
  const [companyName, setCompanyName] = useState("");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const companyId = createdId ?? kpi.company.id;
  const firstMonth = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : shiftMonth(monthKey(new Date()), -1);

  const [stage, setStage] = useState<Stage | null>(null);
  const [month, setMonth] = useState(firstMonth);
  const [industryKey, setIndustryKey] = useState<string | null>(asked);
  const [index, setIndex] = useState(0);
  /** Reached the question screen from the check, so Next goes back to it. */
  const [fixing, setFixing] = useState(false);
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const current: Stage = stage ?? (adding ? "name" : asked ? "category" : selection ? (params.edit ? "review" : "questions") : "industry");
  const key = industryKey ?? selection?.industry ?? null;
  const industry = industryOf(key);
  const look = useIndustryColors(key);
  const inputs = key ? KPI_SETS[key].inputs : [];
  const groups = key ? GROUPS[key] : [];
  const group = groups[index];
  const capacity = key ? CAPACITY[key] : undefined;
  const start: Figures = key ? (months[month] ?? carriedForward(key, months, month)) : {};
  const before = months[shiftMonth(month, -1)];
  const valueOf = (k: string) => (typed[k] ? typed[k].value : (start[k] ?? null));

  const collect = (without: string[] = []): Figures => {
    const out: Figures = {};
    for (const i of inputs) {
      const v = valueOf(i.key);
      if (v !== null && !without.includes(i.key)) out[i.key] = v;
    }
    return out;
  };

  const finish = () => router.dismissTo("/my-business");

  /** `skip` leaves this screen's questions unanswered. */
  const next = (skip = false) => {
    if (!key || !group) return;
    if (skip) setTyped((t) => ({ ...t, ...Object.fromEntries(group.keys.map((k) => [k, { text: "", value: null }])) }));
    const figures = collect(skip ? group.keys : []);
    const wrong = Object.keys(figures).length ? figuresProblem(key, figures, t) : null;
    setProblem(wrong);
    if (wrong) return;
    if (!fixing && index < groups.length - 1) setIndex(index + 1);
    else {
      setFixing(false);
      setStage("review");
    }
  };

  const save = () => {
    if (!key) return;
    const figures = collect();
    const wrong = figuresProblem(key, figures, t);
    setProblem(wrong);
    if (wrong) return;
    setSaving(true);
    void saveFigures(userId, companyId, key, month, figures)
      .then(() => {
        // the first month answered: offer the one before, so the dashboard can show change
        if (!params.edit && month === firstMonth && !months[shiftMonth(month, -1)]) setStage("before");
        else finish();
      })
      .catch(() => setProblem(t("myBusiness.err.savePhone")))
      .finally(() => setSaving(false));
  };

  const back = () => {
    setProblem(null);
    if (current === "questions" && fixing) {
      setFixing(false);
      setStage("review");
    } else if (current === "questions" && index > 0) setIndex(index - 1);
    else if (current === "questions" && stage) setStage("category");
    else if (current === "category") setStage("industry");
    else if (current === "industry" && adding) setStage("name");
    else if (current === "review" && !params.edit) setStage("questions");
    else router.back();
  };

  const addBefore = () => {
    setMonth(shiftMonth(month, -1));
    // what rarely changes stays filled in; the rest is asked afresh
    setTyped((t) => Object.fromEntries(inputs.filter((i) => i.fixed && t[i.key]).map((i) => [i.key, t[i.key]])));
    setIndex(0);
    setStage("questions");
  };

  const total = groups.length + 3;
  const done = current === "name" || current === "industry" ? 0 : current === "category" ? 1 : current === "questions" ? index + 2 : current === "review" ? groups.length + 2 : total;
  const use = key ? capacityUse(key, collect()) : null;
  const title = current === "questions" || current === "review" ? monthLabel(month, false, t) : t("myBusiness.setup.title");
  const industryLabel = industry ? say(t, industry.label) : undefined;

  return (
    <Screen>
      <PageHeader title={title} subtitle={current === "questions" && group ? t("myBusiness.setup.step", { n: index + 1, total: groups.length, industry: industryLabel ?? "" }) : industryLabel} onBack={back} />
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt, marginHorizontal: spacing.lg }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }}>
        <View style={{ width: `${(done / total) * 100}%`, height: "100%", backgroundColor: look.accent, borderRadius: 3 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView key={`${current}:${index}:${month}`} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 96, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
          {!ready ? null : current === "name" ? (
            <>
              <Text variant="h1">{t("myBusiness.setup.name")}</Text>
              <TextField value={companyName} onChangeText={setCompanyName} placeholder={t("myBusiness.setup.namePlaceholder")} maxLength={60} autoCapitalize="words" />
              <Button title={t("myBusiness.setup.next")} iconRight="arrow-forward" disabled={!cleanName(companyName)} onPress={() => setStage("industry")} />
            </>
          ) : current === "industry" ? (
            <>
              <Text variant="h1">{t("myBusiness.setup.industry")}</Text>
              <View style={styles.grid}>
                {KPI_INDUSTRIES.map((i) => (
                  <PressableScale key={i.value} onPress={() => { setIndustryKey(i.value); setTyped({}); setIndex(0); setStage("category"); }} accessibilityRole="button" style={[styles.tile, { borderRadius: radius.lg, borderColor: key === i.value ? colors.brand : colors.border, backgroundColor: colors.surface }]}>
                    <IndustryLogo industry={i.value} size={60} />
                    <Text variant="title" style={styles.centred}>
                      {say(t, i.label)}
                    </Text>
                    <Text variant="caption" color="textMuted" style={styles.centred}>
                      {say(t, ABOUT[i.value])}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </>
          ) : current === "category" && industry ? (
            <>
              <Text variant="h1">{t("myBusiness.setup.category")}</Text>
              <OptionList
                options={industry.categories.map((c) => ({ value: c, label: say(t, c) }))}
                value={selection?.industry === industry.value ? selection.category : null}
                onChange={(category) => {
                  const chosen = { industry: industry.value, category };
                  const store = adding && !createdId ? addCompany(userId, companyName, chosen).then(setCreatedId) : saveSelection(userId, companyId, chosen);
                  void store
                    .then(() => {
                      setIndex(0);
                      setStage("questions");
                    })
                    .catch(() => setProblem(t("myBusiness.err.savePhone")));
                }}
              />
            </>
          ) : current === "questions" && group && key ? (
            <>
              <View style={styles.head}>
                <View style={[styles.icon, { backgroundColor: look.soft }]}>
                  <Ionicons name={group.icon as keyof typeof Ionicons.glyphMap} size={26} color={look.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="h2">{say(t, group.title)}</Text>
                  <Text variant="caption" color="textMuted">
                    {group.optional ? t("myBusiness.setup.optional") : t("myBusiness.setup.blank")}
                  </Text>
                </View>
              </View>
              {group.keys.map((k) => {
                const input = inputs.find((i) => i.key === k);
                return input ? (
                  <FigureField key={`${month}-${k}`} input={{ ...input, label: say(t, input.label) }} question={say(t, QUESTIONS[key][k])} value={valueOf(k)} typed={typed[k]} earlier={before?.[k]} earlierLabel={monthLabel(shiftMonth(month, -1), false, t)} onChange={(t) => { setProblem(null); setTyped((all) => ({ ...all, [k]: t })); }} />
                ) : null;
              })}
              {capacity && use && group.keys.includes(capacity.used) && use.used <= use.total ? (
                <Card variant="alt" style={{ gap: 2 }}>
                  <Text variant="h2" numeric>
                    {use.percent.toFixed(0)}% {say(t, capacity.usedWord)}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {use.free.toLocaleString("en-IN")} {say(t, capacity.freeWord)}
                  </Text>
                </Card>
              ) : null}
              <Button title={fixing || index === groups.length - 1 ? t("myBusiness.setup.checkAnswers") : t("myBusiness.setup.next")} iconRight="arrow-forward" onPress={() => next()} />
              {!fixing ? <Button title={group.optional ? t("myBusiness.setup.skipThese") : t("myBusiness.setup.dontKnow")} variant="secondary" onPress={() => next(true)} /> : null}
            </>
          ) : current === "review" && key ? (
            <>
              <Text variant="h1">{t("myBusiness.setup.right")}</Text>
              {groups.map((g, n) => (
                <PressableScale key={g.title} onPress={() => { setIndex(n); setFixing(true); setStage("questions"); }} accessibilityRole="button" accessibilityLabel={t("myBusiness.setup.change", { title: say(t, g.title) })} scaleTo={0.99}>
                  <Card style={{ gap: 8 }}>
                    <View style={styles.head}>
                      <Ionicons name={g.icon as keyof typeof Ionicons.glyphMap} size={18} color={look.accent} />
                      <Text variant="title" style={{ flex: 1 }}>
                        {say(t, g.title)}
                      </Text>
                      <Ionicons name="create-outline" size={18} color={colors.textFaint} />
                    </View>
                    {g.keys.map((k) => {
                      const input = inputs.find((i) => i.key === k);
                      const shown = input ? readBack(input.unit, valueOf(k), t) : null;
                      return (
                        <View key={k} style={styles.answer}>
                          <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                            {input ? say(t, input.label) : null}
                          </Text>
                          <Text variant="label" color={shown?.warning ? "loss" : shown ? "text" : "textFaint"} style={styles.answerValue}>
                            {shown?.text ?? t("myBusiness.setup.notGiven")}
                          </Text>
                        </View>
                      );
                    })}
                  </Card>
                </PressableScale>
              ))}
              <Card>
                <LogoPicker companyId={companyId} />
              </Card>
              <Button title={t("myBusiness.setup.save")} icon="checkmark" loading={saving} onPress={save} />
            </>
          ) : current === "before" ? (
            <>
              <Ionicons name="checkmark-circle" size={56} color={colors.gain} />
              <Text variant="h1">{t("myBusiness.setup.savedAdd", { month: monthLabel(shiftMonth(month, -1), false, t) })}</Text>
              <Text variant="bodySm" color="textMuted">
                {t("myBusiness.setup.twoMonths")}
              </Text>
              <Button title={t("myBusiness.setup.yesAdd", { month: monthLabel(shiftMonth(month, -1), false, t) })} iconRight="arrow-forward" onPress={addBefore} />
              <Button title={t("myBusiness.setup.show")} variant="secondary" onPress={finish} />
            </>
          ) : null}
          {problem ? (
            <Text variant="bodySm" color="loss" accessibilityRole="alert">
              {problem}
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { width: "47%", flexGrow: 1, borderWidth: 1, alignItems: "center", paddingVertical: 18, paddingHorizontal: 8, gap: 8 },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  centred: { textAlign: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  answer: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  answerValue: { flexShrink: 1, textAlign: "right" },
});
