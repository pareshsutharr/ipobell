import React from "react";
import { StyleSheet, View } from "react-native";

import { EmptyState, Section, Text } from "@/components/ui";
import type { Ipo } from "@/features/ipos/types";
import { dateLong, daysUntil } from "@/lib/format";
import { useT, type Translate } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Step {
  key: string;
  label: string;
  date: string | null;
  hint?: string;
}

/** "Today", "In 3 days", "2 days ago" (same rules as relativeDay in lib/format), in the person's language. */
function relativeDayLabel(d: string | null, t: Translate): string {
  const n = daysUntil(d);
  if (n === null) return t("ipoDetail.tba");
  if (n === 0) return t("ipoDetail.day.today");
  if (n === 1) return t("ipoDetail.day.tomorrow");
  if (n === -1) return t("ipoDetail.day.yesterday");
  if (n > 1) return t("ipoDetail.day.in", { n });
  return t("ipoDetail.day.ago", { n: -n });
}

export function TimelineSection({ ipo }: { ipo: Ipo }) {
  const { colors } = useTheme();
  const t = useT();
  const steps: Step[] = [
    { key: "open", label: t("ipoDetail.tl.open"), date: ipo.open_date, hint: t("ipoDetail.tl.openTime") },
    { key: "close", label: t("ipoDetail.tl.close"), date: ipo.close_date, hint: t("ipoDetail.tl.closeTime") },
    { key: "allotment", label: t("ipoDetail.tl.allotment"), date: ipo.allotment_date },
    { key: "refund", label: t("ipoDetail.tl.refund"), date: ipo.refund_date },
    { key: "demat", label: t("ipoDetail.tl.demat"), date: ipo.credit_to_demat_date },
    { key: "listing", label: t("ipoDetail.tl.listing"), date: ipo.listing_date, hint: ipo.listing_on ? t("ipoDetail.tl.on", { ex: ipo.listing_on }) : undefined },
  ].filter((s) => s.date);

  return (
    <Section title={t("ipoDetail.tl.title")} subtitle={ipo.dates_tba ? t("ipoDetail.tl.tba") : undefined}>
      {steps.length === 0 ? (
        <EmptyState compact icon="calendar-outline" title={t("ipoDetail.tl.emptyTitle")} message={t("ipoDetail.tl.emptyBody")} />
      ) : (
        steps.map((s, i) => {
          const d = daysUntil(s.date);
          const state = d === null ? "future" : d < 0 ? "done" : d === 0 ? "today" : "future";
          const last = i === steps.length - 1;
          return (
            <View key={s.key} style={styles.row}>
              <View style={styles.rail}>
                <View style={[styles.dot, { borderColor: state === "future" ? colors.borderStrong : colors.text, backgroundColor: state === "future" ? "transparent" : colors.text }]} />
                {!last ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
              </View>
              <View style={[styles.content, !last && { paddingBottom: 18 }]}>
                <View style={styles.contentTop}>
                  <Text variant="title" color={state === "future" ? colors.textMuted : colors.text} style={{ flex: 1 }}>
                    {s.label}
                  </Text>
                  <Text variant="caption" color={state === "today" ? colors.text : colors.textFaint} weight={state === "today" ? "semibold" : undefined}>
                    {relativeDayLabel(s.date, t)}
                  </Text>
                </View>
                <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                  {dateLong(s.date)}
                  {s.hint ? ` · ${s.hint}` : ""}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 14 },
  rail: { alignItems: "center", width: 12, paddingTop: 5 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  line: { flex: 1, width: StyleSheet.hairlineWidth * 2, marginVertical: 4 },
  content: { flex: 1 },
  contentTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
});
