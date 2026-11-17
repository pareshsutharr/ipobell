// A small card asking a business owner to finish the sign-up questions. Hidden once they are answered.
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { cleanAnswers, progress } from "@/features/onboarding/questions";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { useProfile, useUserId } from "@/lib/auth/hooks";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function BusinessProfilePrompt() {
  const { colors, radius } = useTheme();
  const userId = useUserId();
  const profile = useProfile();
  const [tick, setTick] = useState(0);
  // read again when coming back from the questions
  useFocusEffect(useCallback(() => setTick((t) => t + 1), []));
  const local = useOnboardingStatus(userId, "business", tick);
  if (!local.loaded) return null;

  // what the phone has, plus what the account already has from another phone
  const p = profile.data as (Record<string, unknown> & { company_name?: string | null; city?: string | null }) | null | undefined;
  const server = p?.onboarding && typeof p.onboarding === "object" ? ((p.onboarding as Record<string, unknown>).business as Record<string, unknown> | undefined) : undefined;
  const merged = cleanAnswers("business", { ...(server ?? {}), company_name: p?.company_name ?? undefined, city: p?.city ?? undefined, ...(local.saved?.answers ?? {}) });
  const { answered, total, complete } = progress("business", merged);
  if (complete) return null;

  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/onboarding", params: { role: "business", edit: "1" } })}
      accessibilityRole="button"
      accessibilityLabel={`Tell us about your company. ${answered} of ${total} answered.`}
      style={[styles.card, { borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.surface }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.primarySoft, borderRadius: radius.sm }]}>
        <Ionicons name="create-outline" size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="title">Tell us about your company</Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
          {answered === 0 ? "Five quick questions, about a minute. The tools then start with your details." : `${answered} of ${total} answered. Finish to get results that fit your company.`}
        </Text>
        <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
          <View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.max(6, (answered / total) * 100)}%` }]} />
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  track: { height: 4, borderRadius: 2, overflow: "hidden", marginTop: 8 },
  fill: { height: 4, borderRadius: 2 },
});
