// Shown to a guest wherever family PANs are saved or checked. Creating an account from here links the guest
// account, so the watchlist and anything already saved stay as they are.
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

import { Button, Card, Text } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function SignInRequired({ savedCount = 0 }: { savedCount?: number }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
      <Card variant="alt">
        <Text variant="title">{t("allotment.signIn.title")}</Text>
        <Text variant="bodySm" color="textMuted" style={{ marginTop: 4, lineHeight: 20 }}>
          {t("allotment.signIn.text")}
        </Text>
        {savedCount > 0 ? (
          <Text variant="caption" color="textMuted" style={{ marginTop: 8 }}>
            {savedCount === 1 ? t("allotment.signIn.waitingOne") : t("allotment.signIn.waitingMany", { n: savedCount })}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
          <Button title={t("allotment.signIn.create")} size="sm" variant="dark" icon="person-add-outline" onPress={() => router.push({ pathname: "/sign-in", params: { link: "1" } })} />
          <Button title={t("allotment.signIn.haveAccount")} size="sm" variant="secondary" onPress={() => router.push("/sign-in")} />
        </View>
      </Card>
    </View>
  );
}
