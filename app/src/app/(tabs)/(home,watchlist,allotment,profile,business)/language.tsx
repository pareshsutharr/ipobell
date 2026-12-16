// Choose the app's language. The choice is kept on the phone and applies at once.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Card, PressableScale, Screen, Text } from "@/components/ui";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { LANGUAGES, useLanguage, useT } from "@/lib/i18n";
import { setupNotificationChannels } from "@/lib/notifications/channels";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function LanguageScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const lang = useLanguage((s) => s.lang);
  const setLang = useLanguage((s) => s.setLang);

  return (
    <Screen>
      <PageHeader title={t("lang.title")} subtitle={t("lang.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }}>
        <Card padding={0}>
          {LANGUAGES.map((l, i) => {
            const selected = l.code === lang;
            return (
              <PressableScale
                key={l.code}
                onPress={() => {
                  setLang(l.code);
                  // Android shows the alert channels' names in the phone's settings: rename them in the new language
                  setupNotificationChannels(palette.gold).catch(() => undefined);
                  track("language_change", { language: l.code });
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={l.name}
                scaleTo={0.99}
                testID={`language-${l.code}`}
                style={[styles.row, i < LANGUAGES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="title">{l.native}</Text>
                  {l.native !== l.name ? (
                    <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                      {l.name}
                    </Text>
                  ) : null}
                </View>
                {selected ? <Ionicons name="checkmark-circle" size={20} color={colors.gain} /> : null}
              </PressableScale>
            );
          })}
        </Card>
        <Text variant="caption" color="textFaint">
          {t("shell.lang.note")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
});
