// The end of the dashboard: the owner's companies (tap to switch), add another, delete the one on screen.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Alert, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Text } from "@/components/ui";
import { MAIN_ID, MAX_COMPANIES, type Company } from "@/features/business/companies";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { industryOf } from "@/features/business/industries";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function CompanyList({ companies, active, onSwitch, onAdd, onDelete }: { companies: Company[]; active: Company; onSwitch: (id: string) => void; onAdd: () => void; onDelete: (id: string) => void }) {
  const { colors } = useTheme();
  const canDelete = Boolean(active.selection) || active.id !== MAIN_ID;

  const confirm = () =>
    Alert.alert(`Delete the dashboard of ${active.name}?`, "All its monthly figures and targets on this phone will be deleted. This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(active.id) },
    ]);

  return (
    <View style={{ gap: 10 }}>
      <Text variant="h3">My companies</Text>
      <Card padding={0}>
        {companies.map((c, i) => {
          const on = c.id === active.id;
          return (
            <PressableScale key={c.id} onPress={() => !on && onSwitch(c.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Show ${c.name}`} scaleTo={0.99} style={[styles.row, i < companies.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
              <IndustryLogo industry={c.selection?.industry} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="title" numberOfLines={1}>
                  {c.name}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {c.selection ? `${industryOf(c.selection.industry)?.label} · ${c.selection.category}` : "Not set up yet"}
                </Text>
              </View>
              {on ? <Ionicons name="checkmark-circle" size={20} color={colors.primary} /> : <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />}
            </PressableScale>
          );
        })}
      </Card>
      {companies.length < MAX_COMPANIES ? <Button title="Add another company" icon="add-circle-outline" variant="secondary" onPress={onAdd} /> : null}
      {canDelete ? (
        <PressableScale onPress={confirm} accessibilityRole="button" accessibilityLabel={`Delete the dashboard of ${active.name}`} style={[styles.delete, { borderColor: colors.loss }]}>
          <Ionicons name="trash-outline" size={18} color={colors.loss} />
          <Text variant="title" color="loss">
            Delete this dashboard
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  delete: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 12 },
});
