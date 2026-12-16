// Choose a profile picture: one of the drawn avatars, or a photo from the phone.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { Button, PressableScale, Screen, Text } from "@/components/ui";
import { isGuestUser } from "@/features/applications/family";
import { AvatarError, pickAndUploadPhoto, useSetAvatar } from "@/features/profile/api";
import { Avatar } from "@/features/profile/Avatar";
import { AvatarArt } from "@/features/profile/AvatarArt";
import { parseAvatar, presetsIn, presetValue, type AvatarCategory, type AvatarPreset } from "@/features/profile/avatars";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useProfile, useUserId } from "@/lib/auth/hooks";
import { useAuth } from "@/lib/auth/store";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const CATEGORIES: AvatarCategory[] = ["funny", "money", "crazy"];
const PER_ROW = 4;

export default function AvatarScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const presetName = (p: AvatarPreset) => t(`shell.avatar.preset.${p.key}` as TranslationKey);
  const { width } = useWindowDimensions();
  const userId = useUserId();
  const user = useAuth((s) => s.user);
  const guest = isGuestUser(user);
  const profile = useProfile();
  const setAvatar = useSetAvatar();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = profile.data?.avatar_url ?? null;
  const choice = parseAvatar(current);
  const name = profile.data?.display_name ?? user?.email ?? null;
  const gap = 12;
  const cell = Math.floor((Math.min(width, 560) - spacing.lg * 2 - gap * (PER_ROW - 1)) / PER_ROW);
  const busy = uploading || setAvatar.isPending;

  const save = async (value: string | null, kind: "preset" | "photo" | "none") => {
    setError(null);
    try {
      await setAvatar.mutateAsync(value);
      track("avatar_change", { kind });
    } catch (e) {
      setError(t(`shell.avatar.fail.${e instanceof AvatarError ? e.kind : "failed"}`));
    }
  };

  const upload = async () => {
    if (busy) return;
    if (guest || !userId) return setError(t("shell.avatar.fail.sign_in"));
    setError(null);
    setUploading(true);
    try {
      const url = await pickAndUploadPhoto(userId);
      if (url) await save(url, "photo");
    } catch (e) {
      setError(t(`shell.avatar.fail.${e instanceof AvatarError ? e.kind : "failed"}`));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Screen>
      <PageHeader title={t("shell.avatar.title")} subtitle={t("shell.avatar.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.preview}>
          <View style={[styles.ring, { borderColor: colors.border }]}>
            <Avatar value={current} name={name} size={112} guest={guest && choice.kind === "none"} />
          </View>
          <Text variant="caption" color="textMuted" style={{ marginTop: 10 }}>
            {choice.kind === "preset" ? presetName(choice.preset) : choice.kind === "photo" ? t("shell.avatar.yourPhoto") : t("shell.avatar.noPicture")}
          </Text>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          <Button title={choice.kind === "photo" ? t("shell.avatar.changePhoto") : t("shell.avatar.upload")} icon="image-outline" variant="dark" loading={uploading} disabled={busy} onPress={() => void upload()} />
          {choice.kind !== "none" ? <Button title={t("shell.avatar.remove")} icon="close-circle-outline" variant="secondary" disabled={busy} onPress={() => void save(null, "none")} /> : null}
        </View>
        {error ? (
          <Text variant="bodySm" color="loss" align="center" style={{ marginTop: 12 }} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {guest && !error ? (
          <Text variant="caption" color="textFaint" align="center" style={{ marginTop: 10 }}>
            {t("shell.avatar.fail.sign_in")}
          </Text>
        ) : null}

        {CATEGORIES.map((category) => (
          <View key={category} style={{ marginTop: spacing.xl }}>
            <Text variant="h3">{t(`shell.avatar.category.${category}`)}</Text>
            <View style={[styles.grid, { gap, marginTop: 12 }]}>
              {presetsIn(category).map((p) => {
                const selected = choice.kind === "preset" && choice.preset.key === p.key;
                return (
                  <PressableScale
                    key={p.key}
                    onPress={() => void save(presetValue(p.key), "preset")}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t("shell.avatar.presetA11y", { name: presetName(p) })}
                    accessibilityState={{ selected }}
                    style={{ width: cell, alignItems: "center", gap: 6 }}
                  >
                    <View style={[styles.cell, { width: cell, height: cell, borderRadius: cell / 2, borderColor: selected ? colors.brand : "transparent" }]}>
                      <AvatarArt preset={p} size={cell - 8} />
                      {selected ? (
                        <View style={[styles.tick, { backgroundColor: colors.brand, borderColor: colors.background }]}>
                          <Ionicons name="checkmark" size={12} color={colors.textOnBrand} />
                        </View>
                      ) : null}
                    </View>
                    <Text variant="caption" color={selected ? "text" : "textMuted"} numberOfLines={1} style={{ maxWidth: cell }}>
                      {presetName(p)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ))}

        <Text variant="caption" color="textFaint" style={{ marginTop: spacing.xl, lineHeight: 17 }}>
          {t("shell.avatar.note")}
        </Text>
        <Button title={t("shell.common.done")} variant="secondary" fullWidth onPress={() => (router.canGoBack() ? router.back() : router.replace("/profile"))} style={{ marginTop: spacing.lg, borderRadius: radius.md }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: "center", paddingTop: 8, paddingBottom: 16 },
  ring: { padding: 4, borderRadius: 64, borderWidth: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { alignItems: "center", justifyContent: "center", borderWidth: 2 },
  tick: { position: "absolute", right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
