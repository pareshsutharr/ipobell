// The one story on the business owner's home screen: what is going on in their industry today.
// A coloured ring means there is something they have not seen yet. Tap to watch it full screen.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { useSeen, useStories } from "@/features/stories/api";
import { colorsFor, shortName, summarize } from "@/features/stories/stories";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

const RING = 72;

export function IndustryStory() {
  const { colors, radius } = useTheme();
  const t = useT();
  const { groups, topic, loading } = useStories();
  const seen = useSeen();

  if (loading) return <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.border, height: 112 }]} />;

  const s = summarize(groups, seen);
  const name = topic ? shortName(topic) : t("shell.story.yourBusiness");
  const [from, to] = colorsFor(topic);
  const fresh = s.unseen > 0;
  const title = s.total === 0 ? t("shell.story.questions") : fresh ? t(s.unseen === 1 ? "shell.story.forYouOne" : "shell.story.forYou", { n: s.unseen }) : t("shell.story.upToDate");
  const sub = s.total === 0 ? t("shell.story.nothingNew") : (s.preview ?? t("shell.story.previewFallback"));

  return (
    <PressableScale
      onPress={() => router.push("/stories")}
      accessibilityRole="button"
      accessibilityLabel={`${t("shell.story.todayIn", { name })}. ${title}`}
      accessibilityHint={t("shell.story.opensFull")}
      scaleTo={0.98}
      style={[styles.card, { borderRadius: radius.lg, overflow: "hidden" }]}
    >
      <GradientFill from={from} to={to} horizontal />
      <View style={[styles.glow, { right: -60, top: -70 }]} />
      <View style={[styles.glow, { right: 40, bottom: -90, width: 140, height: 140, borderRadius: 70 }]} />

      <View style={[styles.ring, { overflow: "hidden" }]}>
        {fresh ? <GradientFill from="#F59E0B" to="#DB2777" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,255,255,0.35)" }]} />}
        <View style={[styles.gap, { backgroundColor: to }]}>
          <View style={styles.inner}>
            <GradientFill from={from} to={to} />
            {s.picture ? <Image source={{ uri: s.picture }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <Ionicons name="newspaper-outline" size={28} color={palette.white} />}
          </View>
        </View>
      </View>

      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="overline" color={palette.gold} numberOfLines={1}>
          {t("shell.story.todayIn", { name })}
        </Text>
        <Text variant="title" weight="bold" color={palette.white} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" color="rgba(255,255,255,0.78)" numberOfLines={2}>
          {sub}
        </Text>
      </View>

      <View style={styles.play}>
        <Ionicons name="play" size={18} color={palette.navy950} style={{ marginLeft: 2 }} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  glow: { position: "absolute", width: 180, height: 180, borderRadius: 90, backgroundColor: "rgba(255,255,255,0.07)" },
  ring: { width: RING, height: RING, borderRadius: RING / 2, alignItems: "center", justifyContent: "center" },
  gap: { width: RING - 6, height: RING - 6, borderRadius: (RING - 6) / 2, alignItems: "center", justifyContent: "center" },
  inner: { width: RING - 12, height: RING - 12, borderRadius: (RING - 12) / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.gold, alignItems: "center", justifyContent: "center" },
});
