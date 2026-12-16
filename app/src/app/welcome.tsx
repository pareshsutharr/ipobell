// First screen for a signed-out install. Full-height navy: the logo top left, a language chip top right, the
// feature carousel (real screens from the app) filling the middle, and a white sheet at the bottom, rounded only
// on its top corners and running edge to edge, with the three ways in.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, PressableScale, Text } from "@/components/ui";
import { GoogleLogo } from "@/components/ui/GoogleLogo";
import { GradientFill } from "@/components/ui/GradientFill";
import { MailIcon } from "@/components/ui/MailIcon";
import { BrandLogo } from "@/features/shell/components/Brand";
import { WelcomeCarousel } from "@/features/shell/components/WelcomeCarousel";
import { openExternal } from "@/lib/analytics";
import { authErrorMessage, useAuth } from "@/lib/auth/store";
import { env } from "@/lib/env";
import { LANGUAGES, useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

export default function WelcomeScreen() {
  const { colors, radius } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const small = width < 360 || height < 700;
  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);
  const continueAsGuest = useAuth((s) => s.continueAsGuest);
  const [busy, setBusy] = useState<"google" | "guest" | null>(null);

  const onGoogle = async () => {
    setBusy("google");
    try {
      const r = await signInWithGoogle();
      if (r === "ok") router.replace("/");
    } catch (e) {
      Alert.alert("Couldn't sign in with Google", authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onGuest = async () => {
    setBusy("guest");
    try {
      await continueAsGuest();
      router.replace("/");
    } catch (e) {
      Alert.alert("Couldn't continue", authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <GradientFill from={palette.navy800} to={palette.navy950} />

      {/* Logo top left, language top right */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <BrandLogo height={small ? 30 : 36} onDark />
        <LanguageChip />
      </View>

      {/* What the app does, as real screens: business tools first, investors last */}
      <Animated.View entering={FadeIn.delay(80).duration(500)} style={styles.middle}>
        <WelcomeCarousel compact={small} />
      </Animated.View>

      {/* The ways in, on a sheet rounded only at the top */}
      <Animated.View entering={FadeInUp.delay(200).duration(500)} style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 12, paddingTop: small ? 16 : 22, gap: small ? 8 : 10 }]}>
        <PressableScale onPress={onGoogle} disabled={busy !== null} accessibilityRole="button" style={[styles.google, { height: small ? 48 : 52, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface, opacity: busy && busy !== "google" ? 0.6 : 1 }]}>
          <GoogleLogo size={20} />
          <Text variant="title" weight="semibold">
            {busy === "google" ? t("welcome.googleBusy") : t("welcome.google")}
          </Text>
        </PressableScale>
        <Button title={t("welcome.email")} leading={(c) => <MailIcon size={20} color={c} />} variant="primary" size="lg" fullWidth disabled={busy !== null} onPress={() => router.push("/sign-in")} />
        <Pressable onPress={onGuest} disabled={busy !== null} hitSlop={8} accessibilityRole="button" style={[styles.guest, { paddingVertical: small ? 4 : 8 }]}>
          <Text variant="label" weight="semibold" color="text">
            {busy === "guest" ? t("welcome.skipBusy") : t("welcome.skip")}
          </Text>
          {busy === "guest" ? null : <Ionicons name="arrow-forward" size={15} color={colors.text} />}
        </Pressable>
        <Text variant="caption" color="textFaint" align="center" style={{ lineHeight: 15, fontSize: 10.5 }}>
          By continuing you agree to our{" "}
          <Text variant="caption" color="brand" style={{ fontSize: 10.5 }} onPress={() => openExternal(env.links.terms, "Terms")}>
            terms
          </Text>{" "}
          and{" "}
          <Text variant="caption" color="brand" style={{ fontSize: 10.5 }} onPress={() => openExternal(env.links.privacy, "Privacy policy")}>
            privacy policy
          </Text>
          , including recording how you use the app (screens, searches, tool results) to improve it. Information only, not investment advice.
        </Text>
      </Animated.View>
    </View>
  );
}

/** The current language as a small chip; tapping it opens the four choices underneath. */
function LanguageChip() {
  const t = useT();
  const lang = useLanguage((s) => s.lang);
  const setLang = useLanguage((s) => s.setLang);
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
  return (
    <View style={{ zIndex: 10 }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={`${t("lang.subtitle")}: ${current.name}`} accessibilityState={{ expanded: open }} hitSlop={8} style={styles.chip}>
        <Ionicons name="language-outline" size={15} color={palette.white} />
        <Text variant="caption" weight="semibold" color={palette.white}>
          {current.native}
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={13} color="rgba(255,255,255,0.8)" />
      </Pressable>
      {open ? (
        <View style={styles.menu} accessibilityRole="radiogroup">
          {LANGUAGES.map((l) => {
            const on = l.code === lang;
            return (
              <Pressable
                key={l.code}
                onPress={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={l.name}
                style={[styles.menuItem, on ? { backgroundColor: "#F1F4FA" } : null]}
              >
                <Text variant="label" weight={on ? "semibold" : undefined} color={palette.navy950}>
                  {l.native}
                </Text>
                {on ? <Ionicons name="checkmark" size={16} color={palette.navy900} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.navy950 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 6, zIndex: 10 },
  middle: { flex: 1 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  menu: { position: "absolute", top: 40, right: 0, width: 160, backgroundColor: "#FFFFFF", borderRadius: 14, paddingVertical: 6, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  menuItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 10 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20 },
  google: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderWidth: 1 },
  guest: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
