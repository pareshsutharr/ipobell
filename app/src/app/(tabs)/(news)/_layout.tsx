import { Stack } from "expo-router";
import React from "react";

import { useTheme } from "@/lib/theme/ThemeProvider";

// The tab must start on the list of headlines. Without this the tab can open on the story page with no story
// chosen, which shows "This story is no longer here" instead of the news.
export const unstable_settings = {
  anchor: "headlines",
  initialRouteName: "headlines",
};

/** The News tab: the list of headlines, and a story page pushed on top of it. */
export default function NewsTabLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: "slide_from_right" }}>
      <Stack.Screen name="headlines" />
      <Stack.Screen name="story" />
      <Stack.Screen name="my-news" />
    </Stack>
  );
}
