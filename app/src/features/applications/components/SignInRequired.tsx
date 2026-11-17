// Shown to a guest wherever family PANs are saved or checked. Creating an account from here links the guest
// account, so the watchlist and anything already saved stay as they are.
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

import { Button, Card, Text } from "@/components/ui";
import { SIGN_IN_REQUIRED_TEXT } from "@/features/applications/family";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function SignInRequired({ savedCount = 0 }: { savedCount?: number }) {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
      <Card variant="alt">
        <Text variant="title">Sign in to continue</Text>
        <Text variant="bodySm" color="textMuted" style={{ marginTop: 4, lineHeight: 20 }}>
          {SIGN_IN_REQUIRED_TEXT}
        </Text>
        {savedCount > 0 ? (
          <Text variant="caption" color="textMuted" style={{ marginTop: 8 }}>
            {savedCount === 1 ? "1 saved PAN is" : `${savedCount} saved PANs are`} waiting for you.
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
          <Button title="Create account" size="sm" variant="dark" icon="person-add-outline" onPress={() => router.push({ pathname: "/sign-in", params: { link: "1" } })} />
          <Button title="I have an account" size="sm" variant="secondary" onPress={() => router.push("/sign-in")} />
        </View>
      </Card>
    </View>
  );
}
