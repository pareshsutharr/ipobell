// Floating "Ask AI" button on every IPO page. Opens the chat for that IPO.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { StyleSheet } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import type { Ipo } from "@/features/ipos/types";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function AskIpoButton({ ipo }: { ipo: Ipo }) {
  const { colors, radius } = useTheme();
  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/ask-drhp", params: { slug: ipo.slug } })}
      accessibilityRole="button"
      accessibilityLabel="Ask AI about this IPO"
      style={[styles.button, { backgroundColor: colors.primary, borderRadius: radius.pill }]}
      testID="ipo-ask-ai"
    >
      <Ionicons name="sparkles" size={18} color="#FFFFFF" />
      <Text variant="label" color="#FFFFFF">
        Ask AI
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 16,
    bottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 48,
    paddingHorizontal: 18,
    elevation: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
