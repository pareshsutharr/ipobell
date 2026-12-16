import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Switch, View } from "react-native";

import { Button, Card, Disclaimer, ErrorState, FilterChip, Screen, Section, Skeleton, Text } from "@/components/ui";
import type { NotificationPreferences } from "@/features/ipos/types";
import { BOARD_OPTIONS, FILTER_SECTORS, filterSummary, hasFilters, NO_FILTERS, presetOf, readFilters, SIZE_PRESETS, sizeLabel, toggleSector, type NotificationFilters } from "@/features/notifications/filters";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { translator, useT, type TranslationKey } from "@/lib/i18n";
import { useNotificationPreferences, useUpdateNotificationPreferences, useUserId } from "@/lib/auth/hooks";
import { getPushPermissionStatus, registerDeviceForPush, requestPushPermission } from "@/lib/notifications/push";
import { webPushProblem, type WebPushProblem } from "@/lib/notifications/webPush";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme/ThemeProvider";

type PrefKey = Exclude<keyof Omit<NotificationPreferences, "user_id">, keyof NotificationFilters>;

// Each item's wording is shell.notif.pref.<key>.title / .body.
const GROUPS: { title: TranslationKey; items: PrefKey[] }[] = [
  { title: "shell.notif.group.calendar", items: ["new_ipo", "opens_today", "closes_today", "closing_soon"] },
  { title: "shell.notif.group.afterBidding", items: ["allotment", "refund_demat", "listing"] },
  { title: "shell.notif.group.signals", items: ["subscription_milestone", "gmp_change"] },
];

const BOARD_LABEL: Record<string, TranslationKey> = { both: "shell.onb.choice.boards.both", sme: "home.sme", mainboard: "home.mainboard" };

/** Analytics get the summary in English, whatever the screen shows. */
const english = translator("en");

function PrefRow({ title, body, value, onChange, last }: { title: string; body: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text variant="title">{title}</Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
          {body}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.surfaceElevated }} thumbColor="#FFFFFF" accessibilityLabel={title} />
    </View>
  );
}

const WEB_PROBLEM_TEXT: Record<WebPushProblem, TranslationKey> = {
  "ios-install": "shell.notif.web.iosInstall",
  unsupported: "shell.notif.web.unsupported",
  "not-configured": "shell.notif.web.notConfigured",
};

export default function NotificationsScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const userId = useUserId();
  const { data: prefs, isLoading, isError, refetch } = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const [perm, setPerm] = useState<"granted" | "denied" | "undetermined" | null>(null);
  // Web app only: why browser alerts cannot be turned on here (null on phones, and where they can).
  const webProblem = Platform.OS === "web" ? webPushProblem() : null;
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const sendTest = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (userId) await registerDeviceForPush(userId, { force: true });
      const { data, error } = await supabase.functions.invoke("test-push", { method: "POST" });
      if (error) throw error;
      const r = data as { ok: boolean; fcmConfigured?: boolean; devices?: number; reason?: string; success?: number; failure?: number; errors?: string[] };
      if (r.ok) setTestResult({ ok: true, message: r.success === 1 ? t("shell.notif.test.sentOne") : t("shell.notif.test.sent", { n: r.success ?? 0 }) });
      else if (r.fcmConfigured === false) setTestResult({ ok: false, message: t("shell.notif.test.noFcm") });
      else if (!r.devices) setTestResult({ ok: false, message: t("shell.notif.test.notRegistered") });
      else setTestResult({ ok: false, message: r.errors?.[0] ?? r.reason ?? t("shell.notif.test.failed") });
    } catch (e) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  }, [userId, t]);

  const refreshPerm = useCallback(() => {
    getPushPermissionStatus().then(setPerm).catch(() => setPerm(null));
  }, []);
  useFocusEffect(refreshPerm);

  const onRequest = async () => {
    const ok = await requestPushPermission();
    if (ok && userId) registerDeviceForPush(userId, { force: true }).catch(() => undefined);
    refreshPerm();
  };

  const set = (key: PrefKey, value: boolean) => {
    track("notification_pref", { key, value });
    update.mutate({ [key]: value });
  };

  const filters = readFilters(prefs);
  const sizePreset = presetOf(filters);
  const setFilters = (patch: Partial<NotificationFilters>) => {
    const next = { ...filters, ...patch };
    track("notification_pref", { key: "filters", value: filterSummary(next, english) });
    update.mutate(patch);
  };

  return (
    <Screen>
      <PageHeader title={t("shell.common.notifications")} subtitle={t("shell.notif.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ paddingHorizontal: spacing.lg }}>
          {webProblem ? (
            <Card variant="alt" padding={12}>
              <View style={styles.permRow}>
                <Ionicons name={webProblem === "ios-install" ? "add-circle-outline" : "notifications-outline"} size={20} color={colors.textMuted} />
                <Text variant="bodySm" color="textMuted" style={{ flex: 1 }}>
                  {t(WEB_PROBLEM_TEXT[webProblem])} {t("shell.notif.web.savedToAccount")}
                </Text>
              </View>
            </Card>
          ) : perm === "granted" ? (
            <Card variant="alt" padding={12}>
              <View style={styles.permRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.gain} />
                <Text variant="bodySm" color="textMuted" style={{ flex: 1 }}>
                  {t("shell.notif.enabled")}
                </Text>
                <Button title={testing ? t("shell.notif.sending") : t("shell.notif.sendTest")} size="sm" variant="secondary" icon="paper-plane-outline" loading={testing} onPress={sendTest} />
              </View>
              {testResult ? (
                <Text variant="caption" color={testResult.ok ? "gain" : "warning"} style={{ marginTop: 8 }}>
                  {testResult.message}
                </Text>
              ) : null}
            </Card>
          ) : perm === "denied" ? (
            <Card variant="primary">
              <View style={styles.permRow}>
                <Ionicons name="notifications-off-outline" size={22} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text variant="title">{t("shell.notif.blocked")}</Text>
                  <Text variant="bodySm" color="textMuted">
                    {Platform.OS === "web"
                      ? t("shell.notif.blockedWeb")
                      : t("shell.notif.blockedApp")}
                  </Text>
                </View>
              </View>
              {Platform.OS === "web" ? null : <Button title={t("shell.notif.openSettings")} size="sm" icon="settings-outline" style={{ marginTop: 12 }} onPress={() => Linking.openSettings().catch(() => undefined)} />}
            </Card>
          ) : perm === "undetermined" ? (
            <Card variant="primary">
              <View style={styles.permRow}>
                <Ionicons name="notifications-outline" size={22} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text variant="title">{t("shell.notif.turnOn")}</Text>
                  <Text variant="bodySm" color="textMuted">
                    {t("shell.notif.turnOnBody")}
                  </Text>
                </View>
              </View>
              <Button title={t("shell.notif.enable")} size="sm" icon="notifications" style={{ marginTop: 12 }} onPress={onRequest} />
            </Card>
          ) : null}
        </View>

        {isLoading ? (
          <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl, gap: 12 }}>
            <Skeleton height={72} radius={16} />
            <Skeleton height={220} radius={16} />
            <Skeleton height={180} radius={16} />
          </View>
        ) : isError || !prefs ? (
          <ErrorState onRetry={refetch} />
        ) : (
          <>
            <Section title={t("shell.notif.scope")}>
              <Card padding={0}>
                <View style={{ paddingHorizontal: 14 }}>
                  <PrefRow title={t("shell.notif.pref.only_watchlist.title")} body={t("shell.notif.pref.only_watchlist.body")} value={prefs.only_watchlist} onChange={(v) => set("only_watchlist", v)} last />
                </View>
              </Card>
            </Section>
            <Section title={t("shell.notif.whichIpos")} subtitle={filterSummary(filters, t)}>
              <Card style={{ gap: 14 }}>
                <View style={{ gap: 8 }}>
                  <Text variant="label" color="textMuted">
                    {t("shell.notif.board")}
                  </Text>
                  <View style={styles.chips}>
                    {BOARD_OPTIONS.map((o) => (
                      <FilterChip key={o.label} label={t(BOARD_LABEL[o.value ?? "both"])} selected={filters.filter_board === o.value} onPress={() => setFilters({ filter_board: o.value })} />
                    ))}
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text variant="label" color="textMuted">
                    {t("shell.notif.issueSize")}
                  </Text>
                  <View style={styles.chips}>
                    {SIZE_PRESETS.map((p) => (
                      <FilterChip key={p.key} label={sizeLabel(p, t)} selected={sizePreset?.key === p.key} onPress={() => setFilters({ filter_min_issue_cr: p.min, filter_max_issue_cr: p.max })} />
                    ))}
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text variant="label" color="textMuted">
                    {filters.filter_sectors ? t("shell.notif.sectorChosen", { n: filters.filter_sectors.length }) : t("shell.notif.sectorAll")}
                  </Text>
                  <View style={styles.chips}>
                    {FILTER_SECTORS.map((s) => (
                      <FilterChip key={s} label={s} selected={Boolean(filters.filter_sectors?.includes(s))} onPress={() => setFilters({ filter_sectors: toggleSector(filters.filter_sectors, s) })} />
                    ))}
                  </View>
                </View>
                <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
                  {t("shell.notif.filtersNote")}
                </Text>
                {hasFilters(filters) ? <Button title={t("shell.notif.clearFilters")} size="sm" variant="secondary" onPress={() => setFilters(NO_FILTERS)} /> : null}
              </Card>
            </Section>
            {GROUPS.map((g) => (
              <Section key={g.title} title={t(g.title)}>
                <Card padding={0}>
                  <View style={{ paddingHorizontal: 14 }}>
                    {g.items.map((key, i) => (
                      <PrefRow key={key} title={t(`shell.notif.pref.${key}.title`)} body={t(`shell.notif.pref.${key}.body`)} value={Boolean(prefs[key])} onChange={(v) => set(key, v)} last={i === g.items.length - 1} />
                    ))}
                  </View>
                </Card>
              </Section>
            ))}
            {update.isError ? (
              <Text variant="caption" color="loss" align="center" style={{ marginTop: 12 }}>
                {t("shell.notif.saveFailed")}
              </Text>
            ) : null}
          </>
        )}
        <View style={{ marginTop: spacing.xl }}>
          <Disclaimer compact />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  permRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
