// The top of a returning owner's first page: who and which company, then the four things done most often.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { greetingFor } from "@/features/business/greeting";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function DashboardHeader({ company, detail, industry, logo }: { company: string; detail: string; industry: string; logo: string | null }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={[styles.header, { paddingHorizontal: spacing.lg }]} accessibilityRole="header">
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="caption" color="textMuted">
          {greetingFor(new Date().getHours(), t)}
        </Text>
        <Text variant="h2" numberOfLines={1}>
          {company}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      {logo ? <Image source={{ uri: logo }} style={styles.logo} resizeMode="contain" accessibilityLabel={t("myBusiness.logo.company")} /> : <IndustryLogo industry={industry} size={48} />}
    </View>
  );
}

export function QuickRow({ items, accent, soft }: { items: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }[]; accent: string; soft: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.row, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg }]}>
      {items.map((i) => (
        <PressableScale key={i.label} onPress={i.onPress} accessibilityRole="button" accessibilityLabel={i.label} style={styles.item}>
          <View style={[styles.circle, { backgroundColor: soft }]}>
            <Ionicons name={i.icon} size={20} color={accent} />
          </View>
          <Text variant="caption" weight="semibold" numberOfLines={1}>
            {i.label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingBottom: 12 },
  logo: { width: 48, height: 48, borderRadius: 12, backgroundColor: "#FFFFFF" },
  row: { flexDirection: "row", borderWidth: 1, paddingVertical: 12 },
  item: { flex: 1, alignItems: "center", gap: 6 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
