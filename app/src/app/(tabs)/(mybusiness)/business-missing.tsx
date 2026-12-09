// Only the questions a file or sheet did not answer, month by month. Figures that rarely change are filled in
// from an earlier month, to be confirmed.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { FigureField, type Typed } from "@/features/business/components/FigureField";
import { carriedForward, figuresProblem, monthLabel, QUESTIONS, shiftMonth, type Figures, type KpiInput, type Months } from "@/features/business/kpi";
import { missingFor } from "@/features/business/missing";
import { saveMonths, useKpiData } from "@/features/business/useKpi";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** More than this at once is tiring; older months can be completed from the dashboard. */
const MAX_MONTHS = 6;

export default function DashboardMissingScreen() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ months?: string }>();
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const { ready, selection, company, months } = useKpiData();
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [more, setMore] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const industry = selection?.industry;
  const wanted = (params.months ?? "").split(",").filter((m) => months[m]);
  const list = industry
    ? wanted
        .sort()
        .reverse()
        .map((month) => ({ month, ...missingFor(industry, months[month]), start: carriedForward(industry, months, month) }))
        .filter((m) => m.needed.length || m.optional.length)
        .slice(0, MAX_MONTHS)
    : [];
  const optionalCount = list.reduce((a, m) => a + m.optional.length, 0);

  const id = (month: string, key: string) => `${month}:${key}`;
  const valueOf = (month: string, key: string, start: Figures) => (typed[id(month, key)] ? typed[id(month, key)].value : (start[key] ?? null));
  const done = () => router.dismissTo("/my-business");

  const save = () => {
    if (!industry) return;
    const added: Months = {};
    for (const m of list) {
      const answers: Figures = {};
      for (const input of [...m.needed, ...(more ? m.optional : [])]) {
        const value = valueOf(m.month, input.key, m.start);
        if (value !== null) answers[input.key] = value;
      }
      if (!Object.keys(answers).length) continue;
      const wrong = figuresProblem(industry, { ...months[m.month], ...answers });
      if (wrong) {
        setProblem(`${monthLabel(m.month)}: ${wrong}`);
        return;
      }
      added[m.month] = answers;
    }
    if (!Object.keys(added).length) {
      setProblem("Answer at least one question, or tap Skip.");
      return;
    }
    setSaving(true);
    void saveMonths(userId, company.id, industry, added)
      .then(done)
      .catch(() => setProblem("Could not save on this phone. Please try again."))
      .finally(() => setSaving(false));
  };

  const field = (month: string, input: KpiInput, start: Figures) => (
    <FigureField
      key={id(month, input.key)}
      input={input}
      question={QUESTIONS[industry as string][input.key]}
      value={valueOf(month, input.key, start)}
      typed={typed[id(month, input.key)]}
      earlier={months[shiftMonth(month, -1)]?.[input.key]}
      earlierLabel={monthLabel(shiftMonth(month, -1))}
      onChange={(t) => {
        setProblem(null);
        setTyped((all) => ({ ...all, [id(month, input.key)]: t }));
      }}
    />
  );

  return (
    <Screen>
      <PageHeader title="A few things are missing" subtitle={company.name} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 96, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
          {!ready ? null : list.length === 0 ? (
            <>
              <Text variant="body">Nothing is missing.</Text>
              <Button title="Open my dashboard" onPress={done} />
            </>
          ) : (
            <>
              <Text variant="bodySm" color="textMuted">
                Your data did not include these. Answer what you know; your dashboard will show more.
              </Text>
              {list.map((m) =>
                m.needed.length || (more && m.optional.length) ? (
                  <Card key={m.month} style={{ gap: 14 }}>
                    <Text variant="h3">{monthLabel(m.month)}</Text>
                    {m.needed.map((i) => field(m.month, i, m.start))}
                    {more ? m.optional.map((i) => field(m.month, i, m.start)) : null}
                  </Card>
                ) : null,
              )}
              {optionalCount ? (
                <PressableScale onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} style={styles.more}>
                  <Ionicons name={more ? "chevron-up" : "chevron-down"} size={16} color={colors.primary} />
                  <Text variant="label" color="primary">
                    {more ? "Hide the optional questions" : `Show ${optionalCount} optional questions`}
                  </Text>
                </PressableScale>
              ) : null}
              {problem ? (
                <Text variant="bodySm" color="loss" accessibilityRole="alert">
                  {problem}
                </Text>
              ) : null}
              <View style={{ gap: 10 }}>
                <Button title="Save my answers" icon="checkmark" loading={saving} onPress={save} />
                <Button title="Skip for now" variant="secondary" onPress={done} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  more: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 },
});
