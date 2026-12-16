// Data score on the IPO page: four reported figures, the points each earns and the full table used.
// Shown only while the `data_score` feature switch is on (held for legal review). See features/ipos/dataScore.ts.
import React from "react";
import { StyleSheet, View } from "react-native";

import { Section, Text } from "@/components/ui";
import { useFeatureSwitches } from "@/features/flags/useFeatureSwitches";
import { computeDataScore, scoreInputs, scoreText } from "@/features/ipos/dataScore";
import { useFinancials } from "@/features/ipos/hooks";
import type { Ipo } from "@/features/ipos/types";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function DataScoreSection({ ipo }: { ipo: Ipo }) {
  const { colors } = useTheme();
  const t = useT();
  const switches = useFeatureSwitches();
  const { data: rows } = useFinancials(ipo.id);
  if (!switches.dataScore) return null;
  const score = computeDataScore(scoreInputs(ipo, rows, t), t);
  // Nothing reported at all: the financials section already says so.
  if (score.available === 0) return null;

  return (
    <Section title={t("ipoDetail.score.title")} subtitle={t("ipoDetail.score.subtitle")}>
      {score.enough ? (
        <View style={styles.total}>
          <Text variant="display" numeric>
            {scoreText(score, t)}
          </Text>
          <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
            {score.missing.length ? t("ipoDetail.score.totalMissing", { missing: score.missing.join(", "), max: score.max }) : t("ipoDetail.score.totalAll")}
          </Text>
        </View>
      ) : (
        <Text variant="bodySm" color="textMuted">
          {t("ipoDetail.score.noTotal")}
        </Text>
      )}

      <View style={[styles.table, { borderTopColor: colors.border }]}>
        {score.parts.map((p) => (
          <View key={p.key} style={[styles.row, { borderBottomColor: colors.border }]}>
            <View style={styles.rowHead}>
              <Text variant="title" style={{ flex: 1 }}>
                {p.title}
              </Text>
              <Text variant="title" numeric color={p.points === null ? "textFaint" : "text"}>
                {p.points === null ? t("ipoDetail.score.notSpecified") : t("ipoDetail.score.of", { points: p.points, max: p.max })}
              </Text>
            </View>
            <Text variant="bodySm" color="textMuted" style={{ marginTop: 2 }}>
              {p.figure}: {p.valueText}
              {p.source ? ` (${p.source})` : ""}
            </Text>
            <Text variant="caption" color="textFaint" style={{ marginTop: 4, lineHeight: 16 }}>
              {p.bands}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="caption" color="textFaint" style={{ marginTop: 12, lineHeight: 17 }}>
        {t("ipoDetail.score.note")}
      </Text>
    </Section>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  table: { marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  rowHead: { flexDirection: "row", alignItems: "baseline", gap: 12 },
});
