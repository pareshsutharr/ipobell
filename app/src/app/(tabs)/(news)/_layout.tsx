import { Stack } from "expo-router";
import React from "react";

import { useTheme } from "@/lib/theme/ThemeProvider";

/** The News tab has one screen. A headline opens the publisher's page in the browser, so nothing is pushed on top of it. */
export default function NewsTabLayout() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
