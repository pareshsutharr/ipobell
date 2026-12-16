// "Allotment" — family members' IPO applications, one result per person. The server checks the registrar where
// it can; other registrars are checked on their own page inside the app.
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, SectionList, StyleSheet, View } from "react-native";

import { Button, Card, Disclaimer, EmptyState, ErrorState, FilterChip, IconButton, ListSkeleton, PressableScale, Screen, Section, Text } from "@/components/ui";
import { findRegistrar } from "@/features/allotment/registrars";
import { type IpoApplication } from "@/features/applications/api";
import { isWin } from "@/features/applications/celebration";
import { SignInRequired } from "@/features/applications/components/SignInRequired";
import { BUCKET_LABEL_KEY, bucketOf, dashboardStats, familyStatus, isGuestUser, MAX_FAMILY_PANS, mayAutoCheck, resultMessage, sharesLine, statusLook, type Bucket } from "@/features/applications/family";
import { useApplications, useApplicationsRealtime, useDeleteApplication, usePans } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";
import { useCheckWithConsent } from "@/features/applications/useCheckWithConsent";
import { boardLabel, CompanyLogo } from "@/features/ipos/components/IpoBits";
import type { Registrar } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useUserId } from "@/lib/auth/hooks";
import { useAuth } from "@/lib/auth/store";
import { dateShort, daysUntil, timeAgo } from "@/lib/format";
import { useLanguage, useT, type Translate } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

function registrarUrl(r: Registrar | null | undefined): string | null {
  if (r?.status_page) return r.status_page;
  if (r?.website) return r.website;
  return findRegistrar(r?.driver ?? r?.name)?.url ?? null;
}

function registrarShort(r: Registrar | null | undefined, t: Translate): string {
  return findRegistrar(r?.driver ?? r?.name)?.short ?? r?.name ?? t("allotment.registrar");
}
interface Group {
  key: string;
  ipo: NonNullable<IpoApplication["ipo"]>;
  data: IpoApplication[];
}

/** Whether tapping the row asks the registrar again (instead of opening the registrar's page). */
function canRecheck(a: IpoApplication): boolean {
  const s = familyStatus(a.status);
  if (s === "allotted" || s === "partial" || s === "not_allotted" || s === "manual") return false;
  if (!mayAutoCheck(a.ipo?.registrar?.driver)) return false;
  const d = daysUntil(a.ipo?.allotment_date ?? null);
  return d === null || d <= 0;
}

function statusView(a: IpoApplication, colors: ReturnType<typeof useTheme>["colors"], t: Translate): { text: string; color: string; sub?: string } {
  const allot = a.ipo?.allotment_date ?? null;
  const d = daysUntil(allot);
  const status = familyStatus(a.status);
  const look = statusLook(status, t);
  const checked = a.last_checked_at ? t("allotment.checkedAgo", { ago: timeAgo(a.last_checked_at) }) : undefined;
  const shares = sharesLine(status, a.shares_allotted, a.shares_applied, t);
  switch (status) {
    case "allotted":
      return { text: shares ? `${look.label} · ${shares}` : look.label, color: colors.gain, sub: checked };
    case "partial":
      return { text: shares ? `${look.label} · ${shares}` : look.label, color: colors.gain, sub: checked };
    case "not_allotted":
      return { text: look.label, color: colors.loss, sub: checked };
    case "not_applied":
      return { text: look.label, color: colors.textMuted, sub: a.next_check_at ? t("allotment.row.checkAgain") : checked };
    case "manual":
      return { text: t("allotment.row.checkOn", { registrar: registrarShort(a.ipo?.registrar, t) }), color: colors.brand, sub: t("allotment.row.tapToOpen") };
    case "lookup_failed":
      return { text: look.label, color: colors.warning, sub: t("allotment.row.tapToRetry") };
    default:
      if (!mayAutoCheck(a.ipo?.registrar?.driver)) return { text: t("allotment.row.checkOn", { registrar: registrarShort(a.ipo?.registrar, t) }), color: colors.brand, sub: t("allotment.row.checkedOnPage") };
      if (d !== null && d > 0) return { text: t("allotment.row.checkingFrom", { date: dateShort(allot) }), color: colors.textMuted };
      return { text: a.last_checked_at ? look.label : t("allotment.checking"), color: colors.textMuted, sub: a.last_checked_at ? t("allotment.row.keepChecking") : t("allotment.row.startsOnDay") };
  }
}

export default function MyIposScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const lang = useLanguage((st) => st.lang);
  const userId = useUserId();
  const guest = useAuth((st) => isGuestUser(st.user));
  const runCheck = useCheckWithConsent();
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const pans = usePans();
  const apps = useApplications();
  const refetchApps = apps.refetch;
  // refresh when returning from the in-app checker (refetch is referentially stable → no loop)
  useFocusEffect(
    useCallback(() => {
      void refetchApps();
    }, [refetchApps]),
  );
  useApplicationsRealtime(userId);
  const remove = useDeleteApplication();
  const [helpOpen, setHelpOpen] = useState(false);
  const [filter, setFilter] = useState<Bucket | "all">("all");

  const stats = useMemo(() => dashboardStats(apps.data ?? [], pans.data?.length ?? 0), [apps.data, pans.data]);
  const bucketCount: Record<Bucket, number> = { allotted: stats.allotted, not_allotted: stats.notAllotted, in_progress: stats.inProgress, no_application: stats.noApplication };
  // a filter whose group has emptied (a result arrived, an application was removed) falls back to everything
  const activeFilter: Bucket | "all" = filter !== "all" && bucketCount[filter] === 0 ? "all" : filter;

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const a of apps.data ?? []) {
      if (!a.ipo) continue;
      if (activeFilter !== "all" && bucketOf(a.status) !== activeFilter) continue;
      const g = map.get(a.ipo.id) ?? { key: a.ipo.id, ipo: a.ipo, data: [] };
      g.data.push(a);
      map.set(a.ipo.id, g);
    }
    // soonest allotment first
    return [...map.values()].sort((x, y) => (x.ipo.allotment_date ?? "9999").localeCompare(y.ipo.allotment_date ?? "9999"));
  }, [apps.data, activeFilter]);

  const panLabel = useCallback(
    (panId: string) => {
      const p = pans.data?.find((x) => x.id === panId);
      return p ? `${p.label} · ${maskPan(p.pan_last4)}` : t("allotment.familyMember");
    },
    [pans.data, t],
  );

  // Assisted check: registrar page inside the app with IPO + PAN prefilled; the user only solves the CAPTCHA.
  const openRegistrar = useCallback(async (a: IpoApplication) => {
    const url = registrarUrl(a.ipo?.registrar);
    if (!url) {
      Alert.alert(t("allotment.alert.pageUnavailableTitle"), t("allotment.alert.pageUnavailableBody"));
      return;
    }
    router.push({ pathname: "/applications/check", params: { application_id: a.id } });
  }, [t]);



  // Tap a row: ask the registrar again where the server can; otherwise open the registrar's own page.
  const onRowPress = useCallback(
    async (a: IpoApplication) => {
      if (!canRecheck(a) || !a.ipo) return void openRegistrar(a);
      if (checkingId) return;
      setCheckingId(a.id);
      const result = await runCheck(a.ipo.id, [a.pan_id]);
      setCheckingId(null);
      const r = result?.results[0];
      if (!r) return;
      if (isWin(r.status)) return; // allotted: the row turns green by itself
      if (r.status === "manual") return void openRegistrar(a);
      if (r.status === "lookup_failed" || r.status === "pending" || r.status === "not_applied") {
        // the server words its message in English; in another language the same sentence is built here
        const message = lang === "en" ? r.message : resultMessage(r, { registrarName: result?.ipo.registrar ?? null, allotmentDate: result?.ipo.allotmentDate ?? a.ipo.allotment_date }, t);
        Alert.alert(statusLook(r.status, t).label, message, r.status === "lookup_failed" && r.manualUrl ? [{ text: t("allotment.ok"), style: "cancel" }, { text: t("allotment.alert.openRegistrarPage"), onPress: () => void openRegistrar(a) }] : [{ text: t("allotment.ok") }]);
      }
    },
    [openRegistrar, runCheck, checkingId, lang, t],
  );

  const noPans = pans.isSuccess && (pans.data?.length ?? 0) === 0;
  const loading = (apps.isLoading && !apps.data) || (pans.isLoading && !pans.data);

  const hasApps = (apps.data?.length ?? 0) > 0;
  const header = (
    <View>
      {/* Dashboard: who is saved, what was applied for, and how it went */}
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs }}>
        <View style={styles.tiles}>
          <StatTile icon="people-outline" label={t("allotment.tile.members")} value={`${stats.members}`} hint={t("allotment.tile.ofMax", { max: MAX_FAMILY_PANS })} onPress={() => router.push("/applications/pans")} />
          <StatTile icon="document-text-outline" label={t("allotment.tile.applied")} value={`${stats.applied}`} hint={stats.ipos === 1 ? t("allotment.tile.inOneIpo") : t("allotment.tile.inNIpos", { n: stats.ipos })} />
        </View>
        <View style={[styles.tiles, { marginTop: 10 }]}>
          <StatTile icon="checkmark-circle" label={t("allotment.status.allotted")} value={`${stats.allotted}`} hint={stats.sharesAllotted > 0 ? t("allotment.shares.count", { n: stats.sharesAllotted.toLocaleString("en-IN") }) : undefined} tone="gain" onPress={stats.allotted ? () => setFilter(activeFilter === "allotted" ? "all" : "allotted") : undefined} selected={activeFilter === "allotted"} />
          <StatTile icon="close-circle" label={t("allotment.status.notAllotted")} value={`${stats.notAllotted}`} tone="loss" onPress={stats.notAllotted ? () => setFilter(activeFilter === "not_allotted" ? "all" : "not_allotted") : undefined} selected={activeFilter === "not_allotted"} />
        </View>
        {stats.inProgress + stats.noApplication > 0 ? (
          <Text variant="caption" color="textMuted" style={{ marginTop: 10 }}>
            {[stats.inProgress ? t("allotment.dash.inProgressN", { n: stats.inProgress }) : null, stats.noApplication ? t("allotment.dash.noApplicationN", { n: stats.noApplication }) : null].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          <Button title={t("card.checkAllotment")} variant="dark" icon="ribbon-outline" onPress={() => router.push("/applications/add")} style={{ flex: 1 }} />
          <Button title={t("allotment.dash.family")} variant="secondary" icon="people-outline" onPress={() => router.push("/applications/pans")} />
        </View>
      </View>

      {noPans ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
          <Card variant="alt">
            <Text variant="title">{t("allotment.dash.startTitle")}</Text>
            <Text variant="bodySm" color="textMuted" style={{ marginTop: 4, lineHeight: 20 }}>
              {t("allotment.dash.startBody")}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
              <Button title={t("allotment.addMember")} size="sm" variant="dark" icon="person-add-outline" onPress={() => router.push("/applications/pans")} />
              <Button title={t("allotment.help.title")} size="sm" variant="secondary" onPress={() => setHelpOpen(true)} />
            </View>
          </Card>
        </View>
      ) : null}

      {hasApps ? (
        <View style={{ paddingTop: spacing.lg }}>
          <Text variant="h3" style={{ paddingHorizontal: spacing.lg }}>
            {t("allotment.dash.applications")}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingTop: 10, paddingBottom: 4 }}>
            <FilterChip label={t("home.all")} count={stats.applied} selected={activeFilter === "all"} onPress={() => setFilter("all")} />
            {(Object.keys(BUCKET_LABEL_KEY) as Bucket[])
              .filter((b) => bucketCount[b] > 0)
              .map((b) => (
                <FilterChip key={b} label={t(BUCKET_LABEL_KEY[b])} count={bucketCount[b]} selected={activeFilter === b} onPress={() => setFilter(b)} />
              ))}
          </ScrollView>
        </View>
      ) : !noPans && !loading ? (
        <EmptyState icon="ribbon-outline" title={t("allotment.dash.emptyTitle")} message={t("allotment.dash.emptyBody")} actionLabel={t("card.checkAllotment")} onAction={() => router.push("/applications/add")} />
      ) : null}
    </View>
  );

  const footer = (
    <View>

      <Section title={t("allotment.help.title")}>
        <PressableScale onPress={() => setHelpOpen((v) => !v)} style={styles.helpHeader} accessibilityRole="button" accessibilityState={{ expanded: helpOpen }}>
          <Text variant="title" style={{ flex: 1 }}>
            {t("allotment.help.heading")}
          </Text>
          <Ionicons name={helpOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textFaint} />
        </PressableScale>
        {helpOpen ? (
          <View style={{ marginTop: 12, gap: 10 }}>
            {(
              [
                ["allotment.help.autoTitle", "allotment.help.autoBody"],
                ["allotment.help.pageTitle", "allotment.help.pageBody"],
                ["allotment.help.resultsTitle", "allotment.help.resultsBody"],
                ["allotment.help.appNoTitle", "allotment.help.appNoBody"],
                ["allotment.help.privacyTitle", "allotment.help.privacyBody"],
              ] as const
            ).map(([titleKey, bodyKey]) => [t(titleKey), t(bodyKey)]).map(([title, body]) => (
              <View key={title} style={{ gap: 2 }}>
                <Text variant="label">{title}</Text>
                <Text variant="bodySm" color="textMuted">
                  {body}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Section>

      <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        {t("allotment.dash.sourceNote")}
      </Text>
      <Disclaimer compact />
    </View>
  );

  return (
    <Screen>
      <PageHeader title={t("tabs.allotment")} subtitle={t("allotment.subtitle")} noBack right={guest ? undefined : <IconButton icon="add" size={26} accessibilityLabel={t("allotment.checkForIpo")} onPress={() => router.push("/applications/add")} />} />
      {guest ? (
        <SignInRequired savedCount={pans.data?.length ?? 0} />
      ) : loading ? (
        <ListSkeleton count={4} />
      ) : apps.isError && !apps.data ? (
        <ErrorState onRetry={() => void apps.refetch()} />
      ) : (
        <SectionList
          sections={groups}
          keyExtractor={(a) => a.id}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          refreshControl={<RefreshControl refreshing={apps.isRefetching} onRefresh={() => void apps.refetch()} tintColor={colors.textMuted} />}
          contentContainerStyle={{ paddingBottom: 32 }}
          renderSectionHeader={({ section }) => {
            const ipo = (section as Group).ipo;
            const reg = registrarShort(ipo.registrar, t);
            return (
              <PressableScale
                onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: ipo.slug } })}
                style={[styles.groupHeader, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}
                accessibilityRole="button"
              >
                <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="title" numberOfLines={1}>
                    {ipo.display_name ?? ipo.name}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {boardLabel(ipo.board, ipo.sub_type, t)} · {t("card.allotmentListing", { allotment: dateShort(ipo.allotment_date), listing: dateShort(ipo.listing_date) })} · {reg}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            );
          }}
          renderItem={({ item }) => {
            const s = statusView(item, colors, t);
            return (
              <PressableScale onPress={() => void onRowPress(item)} disabled={checkingId === item.id} style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]} accessibilityRole="button">
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="body" numberOfLines={1}>
                    {panLabel(item.pan_id)}
                  </Text>
                  {item.application_no ? (
                    <Text variant="caption" color="textFaint" numberOfLines={1}>
                      {t("allotment.row.appNo", { no: item.application_no })}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end", maxWidth: "58%" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <Ionicons name={statusLook(familyStatus(item.status), t).icon} size={14} color={s.color} />
                    <Text variant="label" color={s.color} numberOfLines={1} align="right" style={{ flexShrink: 1 }}>
                      {checkingId === item.id ? t("allotment.checking") : s.text}
                    </Text>
                  </View>
                  {s.sub ? (
                    <Text variant="caption" color="textFaint" numberOfLines={1} align="right">
                      {s.sub}
                    </Text>
                  ) : null}
                </View>
                <IconButton
                  icon="trash-outline"
                  size={18}
                  color={colors.textFaint}
                  accessibilityLabel={t("allotment.row.removeA11y")}
                  style={{ width: 32, height: 32 }}
                  onPress={() =>
                    Alert.alert(t("allotment.row.removeTitle"), `${panLabel(item.pan_id)} · ${item.ipo?.display_name ?? item.ipo?.name ?? ""}`, [
                      { text: t("allotment.cancel"), style: "cancel" },
                      { text: t("allotment.remove"), style: "destructive", onPress: () => remove.mutate(item.id) },
                    ])
                  }
                />
              </PressableScale>
            );
          }}
          renderSectionFooter={() => <View style={{ height: spacing.md }} />}
        />
      )}
    </Screen>
  );
}


/** One number on the dashboard. Tappable tiles filter the list or open a screen. */
function StatTile({ icon, label, value, hint, tone, onPress, selected }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; hint?: string; tone?: "gain" | "loss"; onPress?: () => void; selected?: boolean }) {
  const { colors, radius } = useTheme();
  const fg = tone === "gain" ? colors.gain : tone === "loss" ? colors.loss : colors.text;
  const bg = tone === "gain" ? colors.gainSoft : tone === "loss" ? colors.lossSoft : colors.surfaceAlt;
  const body = (
    <>
      <View style={styles.tileTop}>
        <Ionicons name={icon} size={16} color={fg} />
        <Text variant="caption" color={tone ? fg : "textMuted"} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </Text>
        {onPress ? <Ionicons name={selected ? "funnel" : "chevron-forward"} size={12} color={colors.textFaint} /> : null}
      </View>
      <View style={styles.tileValue}>
        <Text variant="h1" color={fg} numeric style={{ fontSize: 26, lineHeight: 32 }}>
          {value}
        </Text>
        {hint ? (
          <Text variant="caption" color="textFaint" numberOfLines={1} style={{ flexShrink: 1, marginBottom: 4 }}>
            {hint}
          </Text>
        ) : null}
      </View>
    </>
  );
  const style = [styles.tile, { backgroundColor: bg, borderRadius: radius.md, borderColor: selected ? fg : "transparent" }];
  return onPress ? (
    <PressableScale onPress={onPress} style={style} accessibilityRole="button" accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ""}`} accessibilityState={{ selected: Boolean(selected) }}>
      {body}
    </PressableScale>
  ) : (
    <View style={style} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ""}`}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1 },
  tileTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  tileValue: { flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 2 },
  groupHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingLeft: 68, borderBottomWidth: StyleSheet.hairlineWidth },
  grid: { gap: 0 },
  registrar: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  helpHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
});
