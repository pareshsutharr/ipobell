// A story ring around a business owner's profile picture, like Instagram: coloured while there is something new
// in their industry story, grey once it is all seen. Tapping the picture opens the story.
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { useSeen, useStories } from "@/features/stories/api";
import { shortName, summarize } from "@/features/stories/stories";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const RING = 3;
const GAP = 2;

export function StoryRing({ size, children }: { size: number; children: React.ReactNode }) {
  const { colors } = useTheme();
  const t = useT();
  const { groups, topic } = useStories();
  const seen = useSeen();
  const s = summarize(groups, seen);
  const fresh = s.unseen > 0;
  const outer = size + (RING + GAP) * 2;
  const where = topic ? shortName(topic) : t("shell.story.yourBusiness");
  const label = fresh ? t(s.unseen === 1 ? "shell.story.ringNewOne" : "shell.story.ringNew", { name: where, n: s.unseen }) : t("shell.story.openToday");

  return (
    <PressableScale onPress={() => router.push("/stories")} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} scaleTo={0.94}>
      <View style={{ width: outer, height: outer, borderRadius: outer / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {fresh ? <GradientFill from="#F59E0B" to="#DB2777" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.borderStrong }]} />}
        <View style={{ width: size + GAP * 2, height: size + GAP * 2, borderRadius: (size + GAP * 2) / 2, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>{children}</View>
      </View>
    </PressableScale>
  );
}

/** "● 12 new updates in Textile", under the owner's name. Nothing when all is seen. */
export function StoryHint() {
  const t = useT();
  const { groups, topic } = useStories();
  const seen = useSeen();
  const s = summarize(groups, seen);
  if (!s.unseen) return null;
  return (
    <Text variant="caption" weight="semibold" color="#DB2777" numberOfLines={1}>
      {`● ${t(s.unseen === 1 ? "shell.story.hintOne" : "shell.story.hint", { n: s.unseen, name: topic ? shortName(topic) : t("shell.story.yourBusiness") })}`}
    </Text>
  );
}
