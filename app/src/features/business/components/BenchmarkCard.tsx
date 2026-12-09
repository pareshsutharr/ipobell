// "How you compare": each measure that has a benchmark, with the typical range drawn as a band and the owner's
// figure as a marker, in words, with the source. Describes position; does not grade the business.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Card, PressableScale, Text } from "@/components/ui";
import { compare, scaleOf, type Benchmark } from "@/features/business/benchmarks";
import { formatKpi, type Kpi } from "@/features/business/kpi";
import { openExternal } from "@/lib/analytics";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function BenchmarkCard({ benchmarks, measures, accent }: { benchmarks: Benchmark[]; measures: { kpi: Kpi; now: number | null }[]; accent: string }) {
  const { colors } = useTheme();
  const rows = measures.flatMap((m) => {
    const b = benchmarks.find((x) => x.kpi === m.kpi.key);
    return b ? [{ ...m, b }] : [];
  });

  if (rows.length === 0) {
    return (
      <Card variant="alt" style={{ gap: 4 }}>
        <Text variant="title">How you compare</Text>
        <Text variant="bodySm" color="textMuted">
          No industry benchmark is available yet for these measures. Our team will add them.
        </Text>
      </Card>
    );
  }

  return (
    <Card style={{ gap: 16 }}>
      <Text variant="h3">How you compare</Text>
      {rows.map(({ kpi, now, b }) => {
        const result = now === null ? null : compare(now, b, kpi);
        const bar = now === null ? null : scaleOf(now, b.low, b.high);
        const tone = result?.good === true ? colors.gain : result?.good === false ? colors.loss : accent;
        return (
          <View key={kpi.key} style={{ gap: 6 }}>
            <View style={styles.line}>
              <Text variant="label" style={{ flex: 1 }}>
                {kpi.label}
              </Text>
              <Text variant="numMd" numeric color={now === null ? "textFaint" : "text"}>
                {formatKpi(now, kpi.unit)}
              </Text>
            </View>
            {bar ? (
              <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} accessibilityElementsHidden importantForAccessibility="no">
                <View style={[styles.band, { left: `${bar.low * 100}%`, width: `${Math.max(1.5, (bar.high - bar.low) * 100)}%`, backgroundColor: colors.borderStrong }]} />
                <View style={[styles.marker, { left: `${bar.value * 100}%`, backgroundColor: tone, borderColor: colors.surface }]} />
              </View>
            ) : null}
            <Text variant="caption" color={result?.good === true ? "gain" : result?.good === false ? "loss" : "textMuted"}>
              {result ? `${result.text} (${result.range})` : `Add this figure to compare. Benchmark: ${compare(b.low, b, kpi).range}`}
            </Text>
            <PressableScale onPress={() => b.sourceUrl && openExternal(b.sourceUrl, "benchmark_source")} accessibilityRole={b.sourceUrl ? "link" : "text"} style={styles.line}>
              <Text variant="caption" color="textFaint" style={{ flex: 1 }}>
                {b.temporary ? "Temporary figure · " : ""}
                {b.sourceName}
                {b.period ? `, ${b.period}` : ""}
                {b.scope ? ` · ${b.scope}` : ""}
              </Text>
              {b.sourceUrl ? <Ionicons name="open-outline" size={13} color={colors.textFaint} /> : null}
            </PressableScale>
          </View>
        );
      })}
      <Text variant="caption" color="textFaint">
        Benchmarks describe other businesses, often larger ones than yours. A difference is a reason to look, not a verdict.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { height: 10, borderRadius: 5 },
  band: { position: "absolute", top: 0, bottom: 0, borderRadius: 5 },
  marker: { position: "absolute", top: -3, width: 16, height: 16, marginLeft: -8, borderRadius: 8, borderWidth: 2 },
});
