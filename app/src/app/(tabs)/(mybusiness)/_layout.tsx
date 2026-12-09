import { Stack } from "expo-router";
import React from "react";

import { useTheme } from "@/lib/theme/ThemeProvider";

// The tab must start on the dashboard, not on one of the screens opened from it.
export const unstable_settings = {
  anchor: "my-business",
};

/** The My Business tab: the dashboard, with the questions, file import and missing answers on top of it. */
export default function MyBusinessTabLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: "slide_from_right" }}>
      <Stack.Screen name="my-business" />
      <Stack.Screen name="business-setup" />
      <Stack.Screen name="business-import" />
      <Stack.Screen name="business-missing" />
    </Stack>
  );
}
