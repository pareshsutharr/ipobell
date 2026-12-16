// Profile tab — notifications, saved PANs, appearance, about Be IPO Ready, legal, delete my data.
import * as Application from "expo-application";
import { router } from "expo-router";
import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { usePans } from "@/features/applications/hooks";
import { useWatchlist } from "@/features/watchlist/hooks";
import { BrandLogo } from "@/features/shell/components/Brand";
import { AiBrandMark } from "@/features/assistant/AiButton";
import { MenuRow } from "@/features/shell/components/MenuRow";
import { Avatar } from "@/features/profile/Avatar";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { usePerspective } from "@/features/perspective/store";
import { StoryHint, StoryRing } from "@/features/stories/StoryRing";
import { useAuth } from "@/lib/auth/store";
import { useProfile } from "@/lib/auth/hooks";
import { openExternal } from "@/lib/analytics";
import { env } from "@/lib/env";
import { useTheme, useThemePreference, type ThemePreference } from "@/lib/theme/ThemeProvider";
import { LANGUAGES, useLanguage, useT, type TranslationKey } from "@/lib/i18n";

const THEMES: { value: ThemePreference; label: TranslationKey }[] = [
  { value: "system", label: "shell.profile.themeSystem" },
  { value: "light", label: "shell.profile.themeLight" },
  { value: "dark", label: "shell.profile.themeDark" },
];

export default function ProfileScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const lang = useLanguage((st) => st.lang);
  const { preference, setPreference } = useThemePreference();
  const pans = usePans();
  const watchlist = useWatchlist();
  const deleteAccount = useAuth((s) => s.deleteAccount);
  const signOut = useAuth((s) => s.signOut);
  const user = useAuth((s) => s.user);
  const profile = useProfile();
  const role = usePerspective((s) => s.role);
  const resetPerspective = usePerspective((s) => s.reset);
  const [deleting, setDeleting] = useState(false);
  const isGuest = !user || Boolean(user.is_anonymous) || !user.email;
  const displayName = profile.data?.display_name ?? (user?.user_metadata?.full_name as string | undefined) ?? null;

  const onSignOut = () => {
    Alert.alert(t("shell.profile.signOutQ"), isGuest ? t("shell.profile.signOutGuest") : t("shell.profile.signOutBody"), [
      { text: t("shell.common.cancel"), style: "cancel" },
      {
        text: t("shell.profile.signOut"),
        style: "destructive",
        onPress: async () => {
          await signOut();
          await resetPerspective();
          router.replace("/welcome");
        },
      },
    ]);
  };

  const open = (url: string, label?: string) => openExternal(url, label);

  const onDelete = () => {
    Alert.alert(t("shell.profile.deleteQ"), t("shell.profile.deleteBody"), [
      { text: t("shell.common.cancel"), style: "cancel" },
      {
        text: t("shell.profile.delete"),
        style: "destructive",
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteAccount();
            await resetPerspective();
            Alert.alert(t("shell.common.done"), t("shell.profile.deleted"));
            router.replace("/welcome");
          } catch (e) {
            Alert.alert(t("shell.profile.couldntDelete"), e instanceof Error ? e.message : String(e));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  return (
    <Screen>
      <PageHeader title={t("tabs.profile")} noBack />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 40, gap: spacing.lg }}>
        <Card style={{ gap: 14 }}>
          <View style={styles.account}>
            {role === "business" ? (
              // Business owners: the picture carries their industry story ring; the camera button changes the picture.
              <View>
                <StoryRing size={56}>
                  <Avatar value={profile.data?.avatar_url} name={displayName ?? user?.email ?? null} size={56} guest={isGuest} />
                </StoryRing>
                <PressableScale onPress={() => router.push("/avatar")} accessibilityRole="button" accessibilityLabel={t("shell.profile.changePicture")} hitSlop={8} style={[styles.avatarEdit, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Ionicons name="camera-outline" size={12} color={colors.text} />
                </PressableScale>
              </View>
            ) : (
              <PressableScale onPress={() => router.push("/avatar")} accessibilityRole="button" accessibilityLabel={t("shell.profile.changePicture")} hitSlop={6}>
                <Avatar value={profile.data?.avatar_url} name={displayName ?? user?.email ?? null} size={56} guest={isGuest} />
                <View style={[styles.avatarEdit, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Ionicons name="camera-outline" size={12} color={colors.text} />
                </View>
              </PressableScale>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="h3" numberOfLines={1}>
                {isGuest ? t("shell.profile.guestAccount") : displayName ?? user?.email}
              </Text>
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {isGuest ? t("shell.profile.guestHint") : user?.email}
              </Text>
              {role === "business" ? <StoryHint /> : null}
            </View>
          </View>
          <View style={[styles.roleRow, { borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text variant="caption" color="textMuted">
                {t("shell.profile.usingAs")}
              </Text>
              <Text variant="title">{role === "business" ? t("shell.profile.roleBusiness") : role === "investor" ? t("shell.profile.roleInvestor") : t("shell.profile.notSet")}</Text>
            </View>
            <Button title={t("shell.profile.change")} variant="secondary" size="sm" onPress={() => router.push({ pathname: "/choose-role", params: { change: "1" } })} />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {isGuest ? <Button title={t("shell.signIn.createAccount")} icon="person-add-outline" size="sm" onPress={() => router.push({ pathname: "/sign-in", params: { link: "1" } })} /> : null}
            <Button title={t("shell.profile.signOut")} variant="secondary" size="sm" onPress={onSignOut} />
          </View>
        </Card>

        <Card padding={0}>
          <MenuRow icon="sparkles-outline" leading={<AiBrandMark size={34} />} title={t("assistant.home.title")} subtitle={t("assistant.home.sub")} onPress={() => router.push("/assistant")} />
          <MenuRow
            icon="create-outline"
            title={t("shell.profile.yourDetails")}
            subtitle={role === "business" ? t("shell.profile.detailsBusiness") : t("shell.profile.detailsInvestor")}
            onPress={() => router.push({ pathname: "/onboarding", params: { role: role === "business" ? "business" : "investor", edit: "1" } })}
          />
          <MenuRow icon="language-outline" title={t("lang.title")} subtitle={LANGUAGES.find((l) => l.code === lang)?.native} onPress={() => router.push("/language")} />
          <MenuRow icon="notifications-outline" title={t("shell.common.notifications")} subtitle={t("shell.profile.notifSub")} onPress={() => router.push("/notifications")} />
          <MenuRow icon="ribbon-outline" title={t("shell.profile.checkAllotment")} subtitle={t("shell.profile.checkAllotmentSub")} onPress={() => router.navigate("/allotment")} />
          <MenuRow icon="people-outline" title={t("shell.profile.family")} subtitle={pans.data?.length ? t("shell.profile.familySaved", { n: pans.data.length }) : t("shell.profile.familyEmpty")} onPress={() => router.push("/applications/pans")} />
          <MenuRow icon="bookmark-outline" title={t("tabs.watchlist")} subtitle={watchlist.data?.length ? t("shell.profile.watchCount", { n: watchlist.data.length }) : t("shell.profile.watchEmpty")} onPress={() => router.navigate("/watchlist")} />
          <MenuRow icon="business-outline" title={t("shell.profile.ownBusiness")} subtitle={t("shell.profile.ownBusinessSub")} tone="primary" onPress={() => router.navigate("/business")} last />
        </Card>

        <View>
          <Text variant="overline" color="textFaint" style={{ marginBottom: 8 }}>
            {t("shell.profile.appearance")}
          </Text>
          <View style={styles.themeRow}>
            {THEMES.map((th) => {
              const selected = preference === th.value;
              return (
                <PressableScale
                  key={th.value}
                  onPress={() => setPreference(th.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.theme, { borderRadius: radius.md, borderColor: selected ? colors.text : colors.border, backgroundColor: selected ? colors.text : "transparent" }]}
                >
                  <Text variant="label" color={selected ? colors.background : colors.text}>
                    {t(th.label)}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View>
          <Text variant="overline" color="textFaint" style={{ marginBottom: 8 }}>
            {t("shell.profile.about")}
          </Text>
          <Card>
            <BrandLogo height={34} />
            <Text variant="bodySm" color="textMuted" style={{ marginTop: 12 }}>
              {t("shell.profile.aboutBody", { brand: env.brand.name })}
            </Text>
            <View style={{ marginTop: 12, gap: 8 }}>
              <PressableScale onPress={() => open(env.links.website, "Website")} accessibilityRole="link">
                <Text variant="label" color="brand">
                  beipoready.com
                </Text>
              </PressableScale>
              <PressableScale onPress={() => open(env.links.contact, "Contact us")} accessibilityRole="link">
                <Text variant="label" color="brand">
                  {t("shell.profile.contactUs", { phone: env.brand.phone })}
                </Text>
              </PressableScale>
              <PressableScale onPress={() => router.push("/business/book-call")} accessibilityRole="button">
                <Text variant="label" color="brand">
                  {t("shell.profile.bookCall")}
                </Text>
              </PressableScale>
            </View>
          </Card>
        </View>

        <Card padding={0}>
          <MenuRow icon="information-circle-outline" title={t("shell.profile.aboutApp")} onPress={() => router.push("/about")} />
          <MenuRow icon="shield-checkmark-outline" title={t("shell.legal.privacyTitle")} onPress={() => router.push("/legal/privacy")} />
          <MenuRow icon="alert-circle-outline" title={t("shell.legal.disclaimerTitle")} onPress={() => router.push("/legal/disclaimer")} />
          <MenuRow icon="trash-outline" title={deleting ? t("shell.profile.deleting") : t("shell.profile.deleteData")} tone="danger" onPress={onDelete} last />
        </Card>

        <View style={{ alignItems: "center", gap: 4, marginTop: 8 }}>
          <Text variant="caption" color="textFaint" numeric>
            {t("shell.common.version", { version: Application.nativeApplicationVersion ?? "1.0.0", build: Application.nativeBuildVersion ?? "dev" })}
          </Text>
          <PressableScale onPress={() => open(env.links.dataAttribution, "IPO Guru attribution")} accessibilityRole="link">
            <Text variant="caption" color="textFaint">
              {t("shell.common.dataBy")}
            </Text>
          </PressableScale>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  account: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarEdit: { position: "absolute", right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  roleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  themeRow: { flexDirection: "row", gap: 8 },
  theme: { flex: 1, height: 40, alignItems: "center", justifyContent: "center", borderWidth: 1 },
});
