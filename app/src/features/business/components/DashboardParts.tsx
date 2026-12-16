// The dashboard's layout pieces: the industry's colours for the current light or dark look, the quick jump bar,
// numbered section titles, card headings and the grid of actions.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { themeOf } from "@/features/business/industryTheme";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function useIndustryColors(industry: string | null | undefined) {
  const { mode } = useTheme();
  const theme = themeOf(industry);
  const accent = mode === "dark" ? theme.accentOnDark : theme.accent;
  return { ...theme, accent, soft: `${accent}1F` };
}

export function JumpBar({ items, accent, onJump }: { items: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap }[]; accent: string; onJump: (key: string) => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {items.map((i) => (
        <PressableScale key={i.key} onPress={() => onJump(i.key)} accessibilityRole="button" accessibilityLabel={t("myBusiness.goTo", { label: i.label })} style={[styles.jump, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name={i.icon} size={15} color={accent} />
          <Text variant="label">{i.label}</Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}

export function SectionTitle({ title, subtitle, accent, open, onPress, onLayout }: { title: string; subtitle: string; accent: string; open?: boolean; onPress?: () => void; onLayout?: (e: LayoutChangeEvent) => void }) {
  const { colors, radius } = useTheme();
  const row = (
    <>
      <View style={[styles.rail, { backgroundColor: accent }]} />
      <View style={{ flex: 1 }}>
        <Text variant="h3">{title}</Text>
        <Text variant="caption" color="textMuted">
          {subtitle}
        </Text>
      </View>
      {onPress ? <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={colors.textMuted} style={{ alignSelf: "center" }} /> : null}
    </>
  );
  // the outer View reports where the section starts, for scrolling to it
  return (
    <View onLayout={onLayout} accessibilityRole={onPress ? undefined : "header"}>
      {onPress ? (
        <PressableScale onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} scaleTo={0.99} style={[styles.section, styles.folder, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg }]}>
          {row}
        </PressableScale>
      ) : (
        <View style={styles.section}>{row}</View>
      )}
    </View>
  );
}

export function CardHeading({ icon, title, note, accent, soft }: { icon: keyof typeof Ionicons.glyphMap; title: string; note?: string; accent: string; soft: string }) {
  return (
    <View style={styles.heading}>
      <View style={[styles.headingIcon, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={16} color={accent} />
      </View>
      <Text variant="h3" style={{ flex: 1 }}>
        {title}
      </Text>
      {note ? (
        <Text variant="caption" color="textMuted">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

export interface Action {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  onPress: () => void;
}

export function ActionGrid({ actions, accent, soft }: { actions: Action[]; accent: string; soft: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.grid}>
      {actions.map((a) => (
        <PressableScale key={a.title} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={`${a.title}. ${a.hint}`} style={[styles.action, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg }]}>
          <View style={[styles.actionIcon, { backgroundColor: soft }]}>
            <Ionicons name={a.icon} size={20} color={accent} />
          </View>
          <Text variant="title" numberOfLines={2}>
            {a.title}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {a.hint}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  jump: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  section: { flexDirection: "row", alignItems: "stretch", gap: 10, marginTop: 6 },
  folder: { borderWidth: 1, padding: 12 },
  rail: { width: 4, borderRadius: 2 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8 },
  headingIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { width: "47%", flexGrow: 1, borderWidth: 1, padding: 12, gap: 6 },
  actionIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
