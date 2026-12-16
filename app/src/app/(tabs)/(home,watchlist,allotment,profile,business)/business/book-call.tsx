// Book an IPO readiness call — contact form + direct call / WhatsApp / office details.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Card, PressableScale, Screen, Text } from "@/components/ui";
import { LeadForm } from "@/features/business/components/LeadForm";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { env } from "@/lib/env";
import { openExternal, trackTool } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const AGENDA = ["businessTools.call.agenda.0", "businessTools.call.agenda.1", "businessTools.call.agenda.2", "businessTools.call.agenda.3"] as const;

export default function BookCallScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const open = (url: string, label?: string) => openExternal(url, label);
  useEffect(() => {
    trackTool("book_call", "start");
  }, []);
  return (
    <Screen>
      <PageHeader title={t("businessTools.call.title")} subtitle={t("businessTools.call.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Card variant="alt" style={{ gap: 8 }}>
          <Text variant="overline" color="textFaint">
            {t("businessTools.call.cover")}
          </Text>
          {AGENDA.map((a) => (
            <View key={a} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Ionicons name="checkmark-circle" size={16} color={colors.gain} style={{ marginTop: 2 }} />
              <Text variant="bodySm" style={{ flex: 1 }}>
                {t(a)}
              </Text>
            </View>
          ))}
        </Card>

        <LeadForm source="book-call" title={t("businessTools.lead.cta")} subtitle={t("businessTools.call.lead.subtitle")} cta={t("businessTools.call.lead.cta")} showMessage />

        <Card padding={0}>
          <Row icon="call-outline" title={t("businessTools.call.callUs")} subtitle={env.brand.phone} onPress={() => open(env.links.support)} />
          <Row icon="logo-whatsapp" title="WhatsApp" subtitle={t("businessTools.call.chat")} onPress={() => open(env.links.whatsapp)} />
          <Row icon="mail-outline" title={t("businessTools.call.contact")} subtitle="beipoready.com/contact-us" onPress={() => open(env.links.contact)} />
          <Row icon="location-outline" title={t("businessTools.call.office")} subtitle={`2001, 20th Floor, The Junomoneta Tower, Adajan, Surat 395009`} onPress={() => open("https://maps.google.com/?q=The+Junomoneta+Tower+Adajan+Surat")} last />
        </Card>
        <Text variant="caption" color="textFaint" style={{ borderRadius: radius.sm }}>
          {t("businessTools.call.disclaimer")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

function Row({ icon, title, subtitle, onPress, last }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; subtitle: string; onPress: () => void; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="link" scaleTo={0.99} style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
        <Ionicons name={icon} size={18} color={colors.textMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="title">{title}</Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="open-outline" size={16} color={colors.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
