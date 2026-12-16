// Issue cost estimator — every line item as a share of issue size, plus the stage-wise payment schedule.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Card, Screen, Text } from "@/components/ui";
import { Field, NumberField, ScoreBar } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { calcIssueCost, costText, formatCrLakh } from "@/features/business/tools";
import { useBusinessRules } from "@/features/business/useBusinessRules";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { trackTool } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function IssueCostScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ size?: string }>();
  const initial = params.size && Number(params.size) > 0 ? params.size : "";
  const [sizeText, setSizeText] = useState(initial);
  const [size, setSize] = useState<number | null>(initial ? Number(initial) : null);
  const rules = useBusinessRules();
  const result = useMemo(() => (size !== null ? calcIssueCost(size, rules.issueCost) : null), [size, rules.issueCost]);
  useEffect(() => {
    trackTool("issue_cost", "start");
  }, []);
  useEffect(() => {
    if (!result || size === null) return;
    const t = setTimeout(() => trackTool("issue_cost", "complete", { issue_size_cr: size, total_cr: result.totalCr }), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <Screen>
      <PageHeader title={t("businessTools.cost.title")} subtitle={t("businessTools.cost.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Field label={t("businessTools.cost.size")} hint={t("businessTools.cost.sizeHint")} required>
          <NumberField value={sizeText} onChange={(t, n) => { setSizeText(t); setSize(n); }} placeholder={t("businessTools.common.eg", { n: "20" })} />
        </Field>

        {result ? (
          <Animated.View entering={FadeInDown.springify().damping(16)} style={{ gap: spacing.lg }}>
            <Card variant="primary" style={{ gap: 6 }}>
              <Text variant="overline" color="textFaint">
                {t("businessTools.cost.total")}
              </Text>
              <Text variant="display" numeric>
                {formatCrLakh(result.totalCr)}
              </Text>
              <Text variant="bodySm" color="textMuted">
                {t("businessTools.cost.about", { pct: result.totalPct.toFixed(0), size: formatCrLakh(result.issueSizeCr) })}
              </Text>
            </Card>

            <View style={{ gap: 10 }}>
              <Text variant="overline" color="textFaint">
                {t("businessTools.cost.where")}
              </Text>
              <Card padding={0} style={{ paddingHorizontal: 14 }}>
                {result.items.map((it, i) => (
                  <View key={it.label} style={[styles.row, i < result.items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodySm">{costText(t, it.label)}</Text>
                        {it.hint ? (
                          <Text variant="caption" color="textFaint">
                            {costText(t, it.hint)}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text variant="numSm" numeric>
                          {formatCrLakh(it.amountCr)}
                        </Text>
                        <Text variant="caption" color="textFaint" numeric>
                          {it.pct.toFixed(2)}%
                        </Text>
                      </View>
                    </View>
                    <ScoreBar percent={(it.pct / result.totalPct) * 100} tone={i === 0 ? "primary" : "neutral"} height={4} />
                  </View>
                ))}
              </Card>
            </View>

            <View style={{ gap: 10 }}>
              <Text variant="overline" color="textFaint">
                {t("businessTools.cost.when")}
              </Text>
              <Card padding={0} style={{ paddingHorizontal: 14 }}>
                {result.stages.map((s, i) => (
                  <View key={s.label} style={[styles.stage, i < result.stages.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                    <View style={[styles.dot, { backgroundColor: i === result.stages.length - 1 ? colors.primary : colors.borderStrong }]} />
                    <Text variant="bodySm" style={{ flex: 1 }}>
                      {costText(t, s.label)}
                    </Text>
                    <Text variant="numSm" numeric>
                      {formatCrLakh(s.amountCr)}
                    </Text>
                    <Text variant="caption" color="textFaint" numeric style={{ width: 44, textAlign: "right" }}>
                      {s.pct.toFixed(0)}%
                    </Text>
                  </View>
                ))}
              </Card>
              <Text variant="caption" color="textFaint">
                {t("businessTools.cost.roughly", { pct: result.stages[result.stages.length - 1].pct.toFixed(0) })}
              </Text>
            </View>

            <LeadForm
              source="issue-cost-estimator"
              title={t("businessTools.cost.lead.title")}
              subtitle={t("businessTools.cost.lead.subtitle")}
              cta={t("businessTools.cost.lead.cta")}
              message={`Issue cost estimate requested for issue size ₹${size} Cr (indicative total ${formatCrLakh(result.totalCr)}).`}
              payload={{ "Planned issue size (₹ Cr)": size, "Estimated total cost": formatCrLakh(result.totalCr), "Estimated cost % of issue": `${result.totalPct.toFixed(2)}%` }}
            />
          </Animated.View>
        ) : (
          <Card variant="alt" style={styles.empty}>
            <Ionicons name="receipt-outline" size={28} color={colors.textFaint} />
            <Text variant="bodySm" color="textMuted" align="center">
              {t("businessTools.cost.empty")}
            </Text>
          </Card>
        )}

        <Text variant="caption" color="textFaint">
          {t("businessTools.cost.tips")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 10, gap: 8 },
  stage: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 28 },
});
