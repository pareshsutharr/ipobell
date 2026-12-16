// The first page of My Business for an owner with nothing entered yet: what they get (with a picture of it), the
// industry to start with, the other ways to add figures, and where the figures are kept.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, GradientFill, PressableScale, Text } from "@/components/ui";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { KPI_INDUSTRIES } from "@/features/business/industries";
import { themeOf } from "@/features/business/industryTheme";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

const ABOUT: Record<string, TranslationKey> = {
  healthcare: "businessTools.welcome.about.healthcare",
  hotels: "businessTools.welcome.about.hotels",
  manufacturing: "businessTools.welcome.about.manufacturing",
  retail: "businessTools.welcome.about.retail",
  it: "businessTools.welcome.about.it",
};

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; title: TranslationKey; text: TranslationKey }[] = [
  { icon: "cash-outline", title: "businessTools.welcome.b1.title", text: "businessTools.welcome.b1.text" },
  { icon: "pulse-outline", title: "businessTools.welcome.b2.title", text: "businessTools.welcome.b2.text" },
  { icon: "stats-chart-outline", title: "businessTools.welcome.b3.title", text: "businessTools.welcome.b3.text" },
  { icon: "document-text-outline", title: "businessTools.welcome.b4.title", text: "businessTools.welcome.b4.text" },
];

const BARS = [34, 46, 40, 58, 66, 80];

export function Welcome({ onStart, onExample, onUpload }: { onStart: (industry?: string) => void; onExample: (industry: string) => void; onUpload: () => void }) {
  const { colors, radius } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: 22 }}>
      <View style={styles.hero}>
        <GradientFill from="#143A66" to="#040C18" />
        <Text variant="overline" color={palette.gold}>
          {t("businessTools.welcome.overline")}
        </Text>
        <Text variant="h1" color={palette.white} style={styles.headline}>
          {t("businessTools.welcome.h1")}
          {"\n"}
          <Text variant="h1" color={palette.gold} style={styles.headline}>
            {t("businessTools.welcome.h2")}
          </Text>
        </Text>
        <Text variant="bodySm" color="rgba(255,255,255,0.74)">
          {t("businessTools.welcome.body")}
        </Text>

        {/* a picture of what the dashboard shows; made-up, and marked as such */}
        <View style={styles.preview} accessible accessibilityLabel={t("businessTools.welcome.previewA11y")}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color="rgba(255,255,255,0.6)">
              {t("businessTools.welcome.previewLabel")}
            </Text>
            <Text variant="h2" color={palette.white} numeric>
              ₹18 L
            </Text>
            <Text variant="caption" color={palette.gainBright}>
              {t("businessTools.welcome.previewChange")}
            </Text>
          </View>
          <View style={styles.bars}>
            {BARS.map((h, i) => (
              <View key={i} style={{ width: 9, height: h * 0.8, borderRadius: 3, backgroundColor: i === BARS.length - 1 ? palette.gold : "rgba(212,164,64,0.38)" }} />
            ))}
          </View>
        </View>

        <Button title={t("businessTools.welcome.cta")} iconRight="arrow-forward" variant="gold" textColor={palette.white} onPress={() => onStart()} />
      </View>

      <View style={{ gap: 12 }}>
        <Text variant="h3">{t("businessTools.welcome.whatYouGet")}</Text>
        <View style={styles.grid}>
          {BENEFITS.map((b) => (
            <View key={b.title} style={[styles.benefit, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg }]}>
              <View style={[styles.benefitIcon, { backgroundColor: colors.brandSoft }]}>
                <Ionicons name={b.icon} size={18} color={colors.brand} />
              </View>
              <Text variant="title">{t(b.title)}</Text>
              <Text variant="caption" color="textMuted">
                {t(b.text)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <View>
          <Text variant="h3">{t("businessTools.welcome.choose")}</Text>
          <Text variant="caption" color="textMuted">
            {t("businessTools.welcome.chooseSub")}
          </Text>
        </View>
        <Card padding={0}>
          {KPI_INDUSTRIES.map((i, n) => (
            <View key={i.value} style={[styles.industry, n < KPI_INDUSTRIES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
              <PressableScale onPress={() => onStart(i.value)} accessibilityRole="button" accessibilityLabel={t("businessTools.welcome.startWith", { name: i.label })} scaleTo={0.99} style={styles.industryMain}>
                <IndustryLogo industry={i.value} size={46} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="title" numberOfLines={1}>
                    {i.label}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={2}>
                    {ABOUT[i.value] ? t(ABOUT[i.value]) : null}
                  </Text>
                </View>
              </PressableScale>
              <PressableScale onPress={() => onExample(i.value)} accessibilityRole="button" accessibilityLabel={t("businessTools.welcome.exampleFor", { name: i.label })} hitSlop={8} style={[styles.example, { borderColor: colors.border }]}>
                <Text variant="caption" weight="semibold" color={themeOf(i.value).accent}>
                  {t("businessTools.welcome.example")}
                </Text>
              </PressableScale>
            </View>
          ))}
        </Card>
      </View>

      <PressableScale onPress={onUpload} accessibilityRole="button" style={[styles.upload, { borderColor: colors.borderStrong, borderRadius: radius.lg }]}>
        <Ionicons name="cloud-upload-outline" size={22} color={colors.brand} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{t("businessTools.welcome.sheet")}</Text>
          <Text variant="caption" color="textMuted">
            {t("businessTools.welcome.sheetSub")}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </PressableScale>

      <View style={styles.private}>
        <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
        <Text variant="caption" color="textMuted">
          {t("businessTools.welcome.private")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 10, overflow: "hidden" },
  headline: { fontSize: 27, lineHeight: 35 },
  preview: { flexDirection: "row", alignItems: "flex-end", gap: 12, backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 14, padding: 14, marginVertical: 6 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 5, height: 66 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  benefit: { width: "47%", flexGrow: 1, borderWidth: 1, padding: 12, gap: 6 },
  benefitIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  industry: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  industryMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  example: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  upload: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderStyle: "dashed", padding: 14 },
  private: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
