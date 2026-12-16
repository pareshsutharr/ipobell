// "Who are you?" — one tap, saved to the profile, sets the default perspective.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { PressableScale, Screen, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import type { UserRole } from "@/features/ipos/types";
import { readSaved } from "@/features/onboarding/store";
import { usePerspective } from "@/features/perspective/store";
import { BrandLogo } from "@/features/shell/components/Brand";
import { ROLE_GOLD, RoleIcon } from "@/features/shell/components/RoleIcons";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useProfile, useUserId } from "@/lib/auth/hooks";
import { requestPushPermission } from "@/lib/notifications/push";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

const OPTIONS: { role: UserRole; points: TranslationKey[] }[] = [
  { role: "business", points: ["role.business.point1", "role.business.point2", "role.business.point3"] },
  { role: "investor", points: ["role.investor.point1", "role.investor.point2", "role.investor.point3"] },
];

export default function ChooseRoleScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ change?: string }>();
  const changing = params.change === "1";
  const userId = useUserId();
  const profile = useProfile();
  const setRole = usePerspective((s) => s.setRole);
  const adoptRole = usePerspective((s) => s.adoptRole);
  const [busy, setBusy] = useState<UserRole | null>(null);

  // Role already chosen on another device → adopt it and move on.
  useEffect(() => {
    if (!changing && profile.data?.role) {
      adoptRole(profile.data.role);
      router.replace("/");
    }
  }, [changing, profile.data?.role, adoptRole]);

  const choose = async (role: UserRole) => {
    if (busy) return;
    setBusy(role);
    try {
      track("role_selected", { role, changing });
      await setRole(role, userId);
      // First time in this role: a few questions, then the app. Someone who already answered goes straight in.
      const answered = await readSaved(userId, role);
      if (!answered?.done) {
        router.replace({ pathname: "/onboarding", params: { role } });
        return;
      }
      if (!changing) {
        try {
          await requestPushPermission();
        } catch {
          // never block entry on the permission prompt
        }
      }
      router.replace("/");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen edges={["top", "bottom"]}>
      {changing ? <PageHeader title={t("role.change")} /> : null}
      <ScrollView contentContainerStyle={[styles.body, { paddingHorizontal: spacing.xl }]} showsVerticalScrollIndicator={false}>
        {!changing ? (
          <Animated.View entering={FadeInDown.duration(450)}>
            <BrandLogo height={40} />
            <Text variant="display" style={{ marginTop: 28, fontSize: 30, lineHeight: 37, letterSpacing: -0.5 }}>
              {t("role.title")}
            </Text>
            <Text variant="body" color="textMuted" style={{ marginTop: 8, lineHeight: 22 }}>
              {t("role.sub")}
            </Text>
          </Animated.View>
        ) : null}

        <View style={{ marginTop: changing ? 8 : 26, gap: 14 }}>
          {OPTIONS.map((o, i) => {
            const picked = busy === o.role;
            // The business side is the one we lead with: navy card, gold accents, the free-score badge.
            const featured = o.role === "business";
            const accent = featured ? palette.gold : colors.primary;
            return (
              <Animated.View key={o.role} entering={FadeInDown.delay(110 + i * 90).duration(450)}>
                <PressableScale
                  onPress={() => choose(o.role)}
                  disabled={busy !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`${t(`role.${o.role}.title`)}. ${featured ? `${t("role.business.badge")}. ` : ""}${t(`role.${o.role}.body`)}`}
                  style={[
                    styles.card,
                    { borderRadius: radius.lg, borderWidth: picked ? 2 : 1, opacity: busy && !picked ? 0.5 : 1 },
                    featured ? { overflow: "hidden", borderColor: picked ? palette.gold : "rgba(245,183,49,0.45)" } : { borderColor: picked ? accent : colors.border, backgroundColor: colors.surface },
                  ]}
                >
                  {featured ? <GradientFill from={palette.navy800} to={palette.navy950} /> : null}
                  {featured ? (
                    <View style={styles.badge}>
                      <Ionicons name="sparkles" size={12} color={palette.navy950} />
                      <Text variant="caption" weight="bold" color={palette.navy950}>
                        {t("role.business.badge")}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.cardTop}>
                    <RoleIcon kind={o.role} tile={52} size={32} tone={featured ? "onNavy" : "light"} active={picked && !featured} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="h2" style={{ fontSize: 19 }} color={featured ? palette.white : "text"}>
                        {t(`role.${o.role}.title`)}
                      </Text>
                    </View>
                    <View style={[styles.go, { backgroundColor: featured ? ROLE_GOLD : picked ? accent : colors.surfaceAlt }]}>
                      <Ionicons name={picked ? "checkmark" : "arrow-forward"} size={17} color={featured ? palette.navy950 : picked ? "#FFFFFF" : colors.text} />
                    </View>
                  </View>
                  <Text variant="bodySm" color={featured ? "rgba(255,255,255,0.78)" : "textMuted"} style={{ lineHeight: 20 }}>
                    {t(`role.${o.role}.body`)}
                  </Text>
                  <View style={styles.tags}>
                    {o.points.map((p) => (
                      <View key={p} style={[styles.tag, { backgroundColor: featured ? "rgba(255,255,255,0.1)" : colors.surfaceAlt }]}>
                        <Ionicons name="checkmark-circle" size={13} color={featured ? palette.gold : colors.primary} />
                        <Text variant="caption" weight="semibold" color={featured ? "rgba(255,255,255,0.9)" : "textMuted"}>
                          {t(p)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </PressableScale>
              </Animated.View>
            );
          })}
        </View>

        {!changing ? (
          <Animated.View entering={FadeInDown.delay(320).duration(450)} style={[styles.hint, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
            <Ionicons name="information-circle-outline" size={17} color={colors.textMuted} style={{ marginTop: 1 }} />
            <Text variant="caption" color="textMuted" style={{ flex: 1, lineHeight: 17 }}>
              {t("role.footer")}
            </Text>
          </Animated.View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: "center", paddingTop: 16, paddingBottom: 24 },
  card: { padding: 16, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  go: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: ROLE_GOLD },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  hint: { flexDirection: "row", gap: 8, padding: 12, marginTop: 18 },
});
