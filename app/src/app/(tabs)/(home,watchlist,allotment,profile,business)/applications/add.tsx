// Check allotment: pick an IPO, pick family members (or add one inline), then see one result per person.
// Before allotment day the members are tracked and checked automatically later.
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, Divider, EmptyState, ErrorState, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { shouldCelebrate } from "@/features/applications/celebration";
import { FamilyResultCard } from "@/features/applications/components/FamilyResultCard";
import { MemberForm } from "@/features/applications/components/MemberForm";
import { SignInRequired } from "@/features/applications/components/SignInRequired";
import { allotmentStage, canAddMember, failureText, isGuestUser, mayAutoCheck, memberCounter, relationLabel, splitByStage, summaryLine, type FamilyCheck } from "@/features/applications/family";
import { useAddApplication, useApplications, usePans } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";
import { useCheckWithConsent } from "@/features/applications/useCheckWithConsent";
import { fetchIpos } from "@/features/ipos/api";
import { boardLabel, CompanyLogo } from "@/features/ipos/components/IpoBits";
import type { IpoListItem } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { dateShort, daysUntil } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** IPOs a user may want to check: everything open or closed, upcoming ones opening within a week, and IPOs listed in the last 30 days. */
async function fetchCandidates(): Promise<IpoListItem[]> {
  const [open, closed, upcoming, listed] = await Promise.all([fetchIpos("open", { limit: 60 }), fetchIpos("closed", { limit: 60 }), fetchIpos("upcoming", { limit: 60 }), fetchIpos("listed", { limit: 60 })]);
  const soon = upcoming.filter((i) => {
    const d = daysUntil(i.open_date);
    return d !== null && d <= 7;
  });
  const listedRecent = listed.filter((i) => (daysUntil(i.listing_date) ?? -99) >= -30);
  return [...closed, ...listedRecent, ...open, ...soon];
}

export default function AddApplicationScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ slug?: string }>();
  const guest = useAuth((s) => isGuestUser(s.user));
  const pans = usePans();
  const addApp = useAddApplication();
  const runCheck = useCheckWithConsent();

  const [search, setSearch] = useState("");
  const [ipo, setIpo] = useState<IpoListItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showNewPan, setShowNewPan] = useState(false);
  const [check, setCheck] = useState<FamilyCheck | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [showLater, setShowLater] = useState(false);
  const apps = useApplications();
  const [appNo, setAppNo] = useState("");
  const [lots, setLots] = useState("");
  const [saving, setSaving] = useState(false);

  const candidates = useQuery({ queryKey: ["application-candidates"], queryFn: fetchCandidates, staleTime: 5 * 60 * 1000 });

  // Derived state (set during render, React's recommended pattern): preselect from ?slug= once candidates load.
  const [appliedSlug, setAppliedSlug] = useState<string | null>(null);
  if (params.slug && candidates.data && appliedSlug !== params.slug) {
    setAppliedSlug(params.slug);
    const hit = candidates.data.find((i) => i.slug === params.slug);
    if (hit && !ipo) setIpo(hit);
  }

  // Preselect the only saved PAN once.
  const [autoSelected, setAutoSelected] = useState(false);
  if (!autoSelected && pans.data && pans.data.length === 1) {
    setAutoSelected(true);
    if (selected.size === 0) setSelected(new Set([pans.data[0].id]));
  }

  // IPOs whose allotment is out come first: those are the ones that can be checked. The rest can only be tracked.
  const { ready, later } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (candidates.data ?? []).filter((i) => !q || i.name.toLowerCase().includes(q) || (i.display_name ?? "").toLowerCase().includes(q));
    return splitByStage(list);
  }, [candidates.data, search]);

  /** How many family members are already tracked for each IPO. */
  const trackedByIpo = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of apps.data ?? []) m.set(a.ipo_id, (m.get(a.ipo_id) ?? 0) + 1);
    return m;
  }, [apps.data]);

  const togglePan = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const onSave = useCallback(async () => {
    if (!ipo || selected.size === 0) return;
    setSaving(true);
    const ids = [...selected];
    const result = await runCheck(ipo.id, ids);
    if (result) {
      // Optional details are attached to the tracked applications; they are not needed for the check itself.
      const lotsNum = lots.trim() ? Number(lots) : null;
      if (appNo.trim() || (lotsNum !== null && Number.isFinite(lotsNum))) {
        for (const panId of ids) {
          await addApp.mutateAsync({ ipoId: ipo.id, panId, applicationNo: appNo.trim() || null, lots: lotsNum !== null && Number.isFinite(lotsNum) ? lotsNum : null }).catch(() => undefined);
        }
      }
      setCheck(result);
      // someone was allotted: one tap in the hand; the confetti is in that person's box
      if (shouldCelebrate(result.results)) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    setSaving(false);
  }, [ipo, selected, lots, appNo, addApp, runCheck]);

  const onRetry = useCallback(
    async (panId: string) => {
      if (!ipo) return;
      setRetryingId(panId);
      const result = await runCheck(ipo.id, [panId]);
      setRetryingId(null);
      const fresh = result?.results[0];
      if (fresh) setCheck((prev) => (prev ? { ...prev, results: prev.results.map((r) => (r.panId === panId ? fresh : r)) } : prev));
      if (fresh && shouldCelebrate([fresh])) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    },
    [ipo, runCheck],
  );

  const inputStyle = [styles.input, { borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.text, fontFamily: fonts.regular }];

  // ---------- Guests: saving PANs and checking allotment needs a real account ----------
  if (guest) {
    return (
      <Screen>
        <PageHeader title={t("card.checkAllotment")} subtitle={t("allotment.subtitle")} />
        <SignInRequired savedCount={pans.data?.length ?? 0} />
      </Screen>
    );
  }

  // ---------- Step 3: one result per family member ----------
  if (ipo && check) {
    const done = () => (router.canGoBack() ? router.back() : router.replace("/allotment"));
    const stageNow = allotmentStage(ipo);
    const before = stageNow === "later" || stageNow === "unknown";
    return (
      <Screen>
        <PageHeader title={t("allotment.add.resultsTitle")} subtitle={ipo.display_name ?? ipo.name} onBack={() => setCheck(null)} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 32, gap: 12 }}>
          <Text variant="bodySm" color="textMuted" style={{ lineHeight: 20 }}>
            {before
              ? `${ipo.allotment_date ? t("allotment.add.expectedOnDot", { date: dateShort(ipo.allotment_date) }) : t("allotment.add.dateNotAnnounced")} ${t("allotment.add.nowTracked")}`
              : summaryLine(check.results, t) || t("allotment.add.noResults")}
          </Text>
          {check.results.map((r) => (
            <FamilyResultCard
              key={r.panId}
              result={r}
              ipoName={ipo.display_name ?? ipo.name}
              registrarName={check.ipo.registrar ?? ipo.registrar?.name ?? null}
              allotmentDate={check.ipo.allotmentDate ?? ipo.allotment_date ?? null}
              onRetry={() => void onRetry(r.panId)}
              retrying={retryingId === r.panId}
              onOpenRegistrar={r.applicationId && r.manualUrl ? () => router.push({ pathname: "/applications/check", params: { application_id: r.applicationId as string } }) : undefined}
            />
          ))}
          {check.results.length === 0 ? <EmptyState icon="people-outline" title={t("allotment.add.nothingTitle")} message={t("allotment.add.nothingBody")} compact /> : null}
          <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
            {t("allotment.add.resultsNote")}
          </Text>
          <Button title={t("allotment.done")} variant="dark" size="lg" fullWidth onPress={done} />
        </ScrollView>
      </Screen>
    );
  }

  // ---------- Step 1: choose IPO ----------
  if (!ipo) {
    return (
      <Screen>
        <PageHeader title={t("card.checkAllotment")} subtitle={t("allotment.add.whichIpo")} />
        <View style={[styles.searchWrap, { marginHorizontal: spacing.lg, borderColor: colors.borderStrong, borderRadius: radius.md }]}>
          <Ionicons name="search-outline" size={18} color={colors.textFaint} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t("allotment.add.searchIpos")}
            placeholderTextColor={colors.textFaint}
            style={[styles.searchInput, { color: colors.text, fontFamily: fonts.regular }]}
            autoCorrect={false}
            returnKeyType="search"
          />
          {search ? <IconButton icon="close-circle" size={18} color={colors.textFaint} accessibilityLabel={t("allotment.add.clear")} onPress={() => setSearch("")} /> : null}
        </View>
        {candidates.isLoading ? (
          <ListSkeleton count={5} />
        ) : candidates.isError ? (
          <ErrorState onRetry={() => void candidates.refetch()} />
        ) : ready.length === 0 && later.length === 0 ? (
          <EmptyState icon="search-outline" title={t("allotment.add.noMatchTitle")} message={t("allotment.add.noMatchBody")} />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
            <View style={[styles.sectionHead, { paddingHorizontal: spacing.lg }]}>
              <View style={[styles.dot, { backgroundColor: colors.gain }]} />
              <Text variant="overline" color="textMuted" style={{ flex: 1 }}>
                {t("allotment.add.outCheckNow")}
              </Text>
              <Text variant="caption" color="textFaint" numeric>
                {ready.length}
              </Text>
            </View>
            {ready.length === 0 ? (
              <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, lineHeight: 20 }}>
                {search.trim() ? t("allotment.add.noReadyMatch") : t("allotment.add.noneOut")}
              </Text>
            ) : (
              ready.map((i) => <IpoPickRow key={i.id} ipo={i} tracked={trackedByIpo.get(i.id) ?? 0} onPress={() => setIpo(i)} />)
            )}

            {later.length > 0 ? (
              <>
                <PressableScale onPress={() => setShowLater((v) => !v)} style={[styles.sectionHead, { paddingHorizontal: spacing.lg, marginTop: spacing.lg }]} accessibilityRole="button" accessibilityState={{ expanded: showLater || ready.length === 0 }}>
                  <View style={[styles.dot, { backgroundColor: colors.textFaint }]} />
                  <Text variant="overline" color="textMuted" style={{ flex: 1 }}>
                    {t("allotment.add.notOutTrack")}
                  </Text>
                  <Text variant="caption" color="textFaint" numeric>
                    {later.length}
                  </Text>
                  <Ionicons name={showLater || ready.length === 0 ? "chevron-up" : "chevron-down"} size={16} color={colors.textFaint} />
                </PressableScale>
                {showLater || ready.length === 0 || search.trim() ? later.map((i) => <IpoPickRow key={i.id} ipo={i} tracked={trackedByIpo.get(i.id) ?? 0} onPress={() => setIpo(i)} />) : (
                  <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: 6 }}>
                    {t("allotment.add.laterHint")}
                  </Text>
                )}
              </>
            ) : null}
          </ScrollView>
        )}
      </Screen>
    );
  }

  // ---------- Step 2: family members + details ----------
  const panCount = pans.data?.length ?? 0;
  const canSave = selected.size > 0 && !saving;
  const stage = allotmentStage(ipo);
  const notOutYet = stage === "later" || stage === "unknown";
  return (
    <Screen>
      <PageHeader title={t("card.checkAllotment")} subtitle={ipo.display_name ?? ipo.name} onBack={() => setIpo(null)} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.ipoRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
            <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="title" numberOfLines={1}>
                {ipo.display_name ?? ipo.name}
              </Text>
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {t("allotment.add.allotmentOn", { date: dateShort(ipo.allotment_date) })} · {ipo.registrar?.name ?? t("allotment.add.registrarTba")}
                {notOutYet ? ` · ${t("allotment.add.notOutYet")}` : ""}
              </Text>
            </View>
            <Button title={t("allotment.add.change")} size="sm" variant="ghost" onPress={() => setIpo(null)} />
          </View>

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl }}>
            <Text variant="h3">{t("allotment.add.familyMembers")}</Text>
            <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
              {mayAutoCheck(ipo.registrar?.driver)
                ? t("allotment.add.selectEveryone")
                : ipo.registrar?.name
                  ? t("allotment.add.ownPageNamed", { registrar: ipo.registrar.name })
                  : t("allotment.add.ownPageThis")}
            </Text>
          </View>

          <View style={{ marginTop: spacing.md }}>
            {(pans.data ?? []).map((p) => {
              const on = selected.has(p.id);
              return (
                <PressableScale key={p.id} onPress={() => togglePan(p.id)} style={[styles.panRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                  <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.text : colors.textFaint} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="body" numberOfLines={1}>
                      {p.label}
                    </Text>
                    {relationLabel(p.relation, t) && relationLabel(p.relation, t) !== p.label ? (
                      <Text variant="caption" color="textFaint" numberOfLines={1}>
                        {relationLabel(p.relation, t)}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="numSm" color="textMuted" numeric>
                    {maskPan(p.pan_last4)}
                  </Text>
                </PressableScale>
              );
            })}

            {showNewPan ? (
              <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
                <MemberForm
                  count={panCount}
                  onSaved={(member) => {
                    setSelected((prev) => new Set(prev).add(member.id));
                    setShowNewPan(false);
                  }}
                  onCancel={() => setShowNewPan(false)}
                />
              </View>
            ) : canAddMember(panCount) ? (
              <PressableScale onPress={() => setShowNewPan(true)} style={[styles.panRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]} accessibilityRole="button">
                <Ionicons name="add-circle-outline" size={22} color={colors.brand} />
                <Text variant="body" color="brand" style={{ flex: 1 }}>
                  {t("allotment.addMember")}
                </Text>
                <Text variant="caption" color="textFaint" numeric>
                  {memberCounter(panCount)}
                </Text>
              </PressableScale>
            ) : (
              <View style={[styles.panRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
                <Ionicons name="information-circle-outline" size={20} color={colors.textFaint} />
                <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                  {failureText("limit", t)}
                </Text>
              </View>
            )}
          </View>

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: 10 }}>
            <Text variant="h3">{t("allotment.add.optional")}</Text>
            <TextInput value={appNo} onChangeText={setAppNo} placeholder={t("allotment.add.applicationNo")} placeholderTextColor={colors.textFaint} style={inputStyle} autoCapitalize="characters" autoCorrect={false} />
            <TextInput value={lots} onChangeText={(t) => setLots(t.replace(/[^0-9]/g, ""))} placeholder={t("allotment.add.lotsApplied")} placeholderTextColor={colors.textFaint} style={inputStyle} keyboardType="number-pad" />
            <Text variant="caption" color="textFaint">
              {t("allotment.add.optionalHint")}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[styles.footer, { paddingHorizontal: spacing.lg, borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <Divider />
        <Button
          title={notOutYet ? (selected.size > 1 ? t("allotment.add.trackN", { n: selected.size }) : t("allotment.add.trackAllotment")) : selected.size > 1 ? t("allotment.add.checkN", { n: selected.size }) : t("card.checkAllotment")}
          variant="dark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={!canSave}
          onPress={() => void onSave()}
          style={{ marginTop: 12 }}
        />
      </View>
    </Screen>
  );
}

/** One IPO in the picker: what it is, whether results are out, and how many family members are already tracked. */
function IpoPickRow({ ipo, tracked, onPress }: { ipo: IpoListItem; tracked: number; onPress: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const stage = allotmentStage(ipo);
  const out = stage === "out" || stage === "today";
  const when = stage === "out" ? t("allotment.add.outOn", { date: dateShort(ipo.allotment_date) }) : stage === "today" ? t("countdown.allotmentToday") : stage === "later" ? t("allotment.add.onDate", { date: dateShort(ipo.allotment_date) }) : t("allotment.add.dateNotAnnouncedShort");
  return (
    <PressableScale onPress={onPress} style={[styles.ipoRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]} accessibilityRole="button" accessibilityLabel={`${ipo.display_name ?? ipo.name}. ${when}`}>
      <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="title" numberOfLines={1}>
          {ipo.display_name ?? ipo.name}
        </Text>
        <Text variant="caption" color={out ? "gain" : "textMuted"} numberOfLines={1}>
          {when}
        </Text>
        <Text variant="caption" color="textFaint" numberOfLines={1}>
          {boardLabel(ipo.board, ipo.sub_type, t)}
          {ipo.registrar?.name ? ` · ${ipo.registrar.name}` : ""}
          {tracked > 0 ? ` · ${t("allotment.add.trackedN", { n: tracked })}` : ""}
        </Text>
      </View>
      <Text variant="label" color={out ? "brand" : "textFaint"}>
        {out ? t("allotment.add.check") : t("allotment.add.track")}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10, paddingBottom: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingLeft: 12, borderWidth: 1, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  ipoRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  panRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { height: 46, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  footer: { paddingBottom: 12 },
});
