// The owner's own view of the month: a briefing in words, the measures they chose to watch, trends over three
// months and a "what if" on money.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Card, PressableScale, Text } from "@/components/ui";
import { whatIf, type Trend } from "@/features/business/analysis";
import { CardHeading } from "@/features/business/components/DashboardParts";
import { Sparkline, type Point } from "@/features/business/components/KpiCharts";
import { formatKpi, type Change, type Kpi } from "@/features/business/kpi";
import { lakhText } from "@/features/business/owner";
import { useTheme } from "@/lib/theme/ThemeProvider";

export const MAX_WATCHED = 3;

export function BriefingCard({ lines, streak, accent, soft }: { lines: string[]; streak: number; accent: string; soft: string }) {
  return (
    <Card style={{ gap: 10 }}>
      <CardHeading icon="newspaper-outline" title="Your briefing" note={streak > 1 ? `${streak} months in a row` : undefined} accent={accent} soft={soft} />
      {lines.map((line) => (
        <Text key={line} variant="body">
          {line}
        </Text>
      ))}
    </Card>
  );
}

export interface Watched {
  kpi: Kpi;
  now: number | null;
  change: Change | null;
  trend: Point[];
}

export function WatchCard({ all, chosen, onToggle, accent, soft }: { all: Watched[]; chosen: string[]; onToggle: (key: string) => void; accent: string; soft: string }) {
  const { colors, radius } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const mine = all.filter((w) => chosen.includes(w.kpi.key));
  const full = chosen.length >= MAX_WATCHED;
  return (
    <Card style={{ gap: 10 }}>
      <CardHeading icon="eye-outline" title="I am watching" accent={accent} soft={soft} />
      {mine.length === 0 && !choosing ? (
        <Text variant="bodySm" color="textMuted">
          Pick up to {MAX_WATCHED} measures that matter most to you. They stay here at the top.
        </Text>
      ) : null}
      {mine.map((w) => (
        <View key={w.kpi.key} style={styles.watched}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {w.kpi.label}
            </Text>
            <Text variant="h2" numeric>
              {formatKpi(w.now, w.kpi.unit)}
            </Text>
            {w.change ? (
              <Text variant="caption" color={w.change.good === true ? "gain" : w.change.good === false ? "loss" : "textMuted"}>
                {w.change.text}
              </Text>
            ) : null}
          </View>
          <View style={{ width: 110 }}>
            <Sparkline points={w.trend} color={accent} height={40} />
          </View>
        </View>
      ))}
      {choosing ? (
        <View style={styles.chips}>
          {all.map((w) => {
            const on = chosen.includes(w.kpi.key);
            return (
              <PressableScale key={w.kpi.key} onPress={() => (on || !full ? onToggle(w.kpi.key) : undefined)} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !on && full }} style={[styles.chip, { borderRadius: radius.md, borderColor: on ? accent : colors.border, backgroundColor: on ? soft : colors.surface, opacity: !on && full ? 0.45 : 1 }]}>
                <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={16} color={on ? accent : colors.textFaint} />
                <Text variant="caption" weight="semibold">
                  {w.kpi.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      ) : null}
      <PressableScale onPress={() => setChoosing(!choosing)} accessibilityRole="button" hitSlop={8} style={styles.link}>
        <Ionicons name={choosing ? "checkmark" : "options-outline"} size={16} color={accent} />
        <Text variant="label" color={accent}>
          {choosing ? "Done" : mine.length ? "Change what I watch" : "Choose measures"}
        </Text>
      </PressableScale>
    </Card>
  );
}

export function TrendsCard({ trends, accent, soft }: { trends: Trend[]; accent: string; soft: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: 10 }}>
      <CardHeading icon="trending-up-outline" title="Three-month trends" accent={accent} soft={soft} />
      {trends.length === 0 ? (
        <Text variant="bodySm" color="textMuted">
          Nothing has moved the same way three months in a row. Trends need four months of figures.
        </Text>
      ) : (
        trends.map((t) => (
          <View key={t.key} style={styles.trend}>
            <Ionicons name={t.good ? "checkmark-circle" : "alert-circle"} size={20} color={t.good ? colors.gain : colors.loss} />
            <Text variant="bodySm" style={{ flex: 1 }}>
              {t.text}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

const STEPS = [-10, -5, 0, 5, 10];

export function WhatIfCard({ income, cost, incomeLabel, costLabel, accent, soft }: { income: number | null; cost: number | null; incomeLabel: string; costLabel: string; accent: string; soft: string }) {
  const { colors, radius } = useTheme();
  const [up, setUp] = useState(0);
  const [spend, setSpend] = useState(0);
  const result = whatIf(income, cost, up, spend);

  const row = (label: string, value: number, set: (v: number) => void) => (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View style={styles.steps}>
        {STEPS.map((s) => (
          <PressableScale key={s} onPress={() => set(s)} accessibilityRole="button" accessibilityState={{ selected: value === s }} accessibilityLabel={`${label} ${s} percent`} style={[styles.step, { borderRadius: radius.md, borderColor: value === s ? accent : colors.border, backgroundColor: value === s ? soft : "transparent" }]}>
            <Text variant="label" color={value === s ? accent : colors.text}>
              {s > 0 ? `+${s}%` : `${s}%`}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );

  return (
    <Card style={{ gap: 12 }}>
      <CardHeading icon="calculator-outline" title="What if…" accent={accent} soft={soft} />
      {result ? (
        <>
          {row(`${incomeLabel} changes by`, up, setUp)}
          {row(`${costLabel} change by`, spend, setSpend)}
          <View style={{ gap: 2 }}>
            <Text variant="caption" color="textMuted">
              Profit in a month like this one
            </Text>
            <Text variant="h1" numeric color={result.profit < 0 ? "loss" : "text"}>
              {lakhText(result.profit)}
            </Text>
            {result.more !== 0 ? (
              <Text variant="bodySm" color={result.more > 0 ? "gain" : "loss"}>
                {lakhText(Math.abs(result.more))} {result.more > 0 ? "more" : "less"} a month · {lakhText(Math.abs(result.yearly))} over a year
              </Text>
            ) : null}
          </View>
          <Text variant="caption" color="textFaint">
            Simple arithmetic on this month, not a forecast. More sales usually bring more cost too.
          </Text>
        </>
      ) : (
        <Text variant="bodySm" color="textMuted">
          Add {incomeLabel.toLowerCase()} and {costLabel.toLowerCase()} to try this.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  watched: { flexDirection: "row", alignItems: "center", gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  trend: { flexDirection: "row", gap: 10 },
  steps: { flexDirection: "row", gap: 6 },
  step: { flex: 1, alignItems: "center", borderWidth: 1, paddingVertical: 8 },
});
