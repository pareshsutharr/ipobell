// Check allotment: pick an IPO, pick family members (or add one inline), then see one result per person.
// Before allotment day the members are tracked and checked automatically later.
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, Divider, EmptyState, ErrorState, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { FamilyResultCard } from "@/features/applications/components/FamilyResultCard";
import { MemberForm } from "@/features/applications/components/MemberForm";
import { SignInRequired } from "@/features/applications/components/SignInRequired";
import { canAddMember, FAILURE_TEXT, isGuestUser, mayAutoCheck, memberCounter, relationLabel, summaryLine, type FamilyCheck } from "@/features/applications/family";
import { useAddApplication, usePans } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";
import { useCheckWithConsent } from "@/features/applications/useCheckWithConsent";
import { fetchIpos } from "@/features/ipos/api";
import { boardLabel, CompanyLogo } from "@/features/ipos/components/IpoBits";
import type { IpoListItem } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { dateShort, daysUntil } from "@/lib/format";
import { useTheme } from "@/lib/theme/ThemeProvider";

async function fetchCandidates(): Promise<IpoListItem[]> {
  const [open, closed, upcoming] = await Promise.all([fetchIpos("open", { limit: 60 }), fetchIpos("closed", { limit: 60 }), fetchIpos("upcoming", { limit: 60 })]);
  const soon = upcoming.filter((i) => {
    const d = daysUntil(i.open_date);
    return d !== null && d <= 7;
  });
  const recentListed = await fetchIpos("listed", { limit: 20 });
  const listedRecent = recentListed.filter((i) => (daysUntil(i.listing_date) ?? -99) >= -3);
  return [...open, ...closed, ...soon, ...listedRecent];
}

export default function AddApplicationScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = candidates.data ?? [];
    const seen = new Set<string>();
    return list.filter((i) => {
      if (seen.has(i.id)) return false;
      seen.add(i.id);
      return !q || i.name.toLowerCase().includes(q) || (i.display_name ?? "").toLowerCase().includes(q);
    });
  }, [candidates.data, search]);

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
    },
    [ipo, runCheck],
  );

  const inputStyle = [styles.input, { borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.text, fontFamily: fonts.regular }];

  // ---------- Guests: saving PANs and checking allotment needs a real account ----------
  if (guest) {
    return (
      <Screen>
        <PageHeader title="Check allotment" subtitle="For you and your family" />
        <SignInRequired savedCount={pans.data?.length ?? 0} />
      </Screen>
    );
  }

  // ---------- Step 3: one result per family member ----------
  if (ipo && check) {
    const done = () => (router.canGoBack() ? router.back() : router.replace("/allotment"));
    const before = (daysUntil(ipo.allotment_date) ?? 0) > 0;
    return (
      <Screen>
        <PageHeader title="Allotment results" subtitle={ipo.display_name ?? ipo.name} onBack={() => setCheck(null)} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 32, gap: 12 }}>
          <Text variant="bodySm" color="textMuted" style={{ lineHeight: 20 }}>
            {before
              ? `Allotment is expected on ${dateShort(ipo.allotment_date)}. These members are now tracked: we check from that day and notify you.`
              : summaryLine(check.results) || "No results."}
          </Text>
          {check.results.map((r) => (
            <FamilyResultCard
              key={r.panId}
              result={r}
              ipoName={ipo.display_name ?? ipo.name}
              registrarName={check.ipo.registrar ?? ipo.registrar?.name ?? null}
              onRetry={() => void onRetry(r.panId)}
              retrying={retryingId === r.panId}
              onOpenRegistrar={r.applicationId && r.manualUrl ? () => router.push({ pathname: "/applications/check", params: { application_id: r.applicationId as string } }) : undefined}
            />
          ))}
          {check.results.length === 0 ? <EmptyState icon="people-outline" title="Nothing to show" message="No family member was selected." compact /> : null}
          <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
            {"Results come from the registrar's own status service and may lag the official basis of allotment. A check that could not be completed is never shown as \"not allotted\"."}
          </Text>
          <Button title="Done" variant="dark" size="lg" fullWidth onPress={done} />
        </ScrollView>
      </Screen>
    );
  }

  // ---------- Step 1: choose IPO ----------
  if (!ipo) {
    return (
      <Screen>
        <PageHeader title="Check allotment" subtitle="Which IPO did you apply for?" />
        <View style={[styles.searchWrap, { marginHorizontal: spacing.lg, borderColor: colors.borderStrong, borderRadius: radius.md }]}>
          <Ionicons name="search-outline" size={18} color={colors.textFaint} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search open & recent IPOs"
            placeholderTextColor={colors.textFaint}
            style={[styles.searchInput, { color: colors.text, fontFamily: fonts.regular }]}
            autoCorrect={false}
            returnKeyType="search"
          />
          {search ? <IconButton icon="close-circle" size={18} color={colors.textFaint} accessibilityLabel="Clear" onPress={() => setSearch("")} /> : null}
        </View>
        {candidates.isLoading ? (
          <ListSkeleton count={5} />
        ) : candidates.isError ? (
          <ErrorState onRetry={() => void candidates.refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState icon="search-outline" title="No matching IPO" message="Only IPOs that are open, recently closed or listing in the last few days can be tracked." />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
            {filtered.map((i) => (
              <PressableScale key={i.id} onPress={() => setIpo(i)} style={[styles.ipoRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]} accessibilityRole="button">
                <CompanyLogo uri={i.logo_url} name={i.name} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="title" numberOfLines={1}>
                    {i.display_name ?? i.name}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {boardLabel(i.board, i.sub_type)} · Allotment {dateShort(i.allotment_date)}
                    {i.registrar?.name ? ` · ${i.registrar.name}` : ""}
                    {(daysUntil(i.allotment_date) ?? 0) > 0 ? " · not out yet" : ""}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            ))}
          </ScrollView>
        )}
      </Screen>
    );
  }

  // ---------- Step 2: family members + details ----------
  const panCount = pans.data?.length ?? 0;
  const canSave = selected.size > 0 && !saving;
  const notOutYet = (daysUntil(ipo.allotment_date) ?? 0) > 0;
  return (
    <Screen>
      <PageHeader title="Check allotment" subtitle={ipo.display_name ?? ipo.name} onBack={() => setIpo(null)} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.ipoRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
            <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="title" numberOfLines={1}>
                {ipo.display_name ?? ipo.name}
              </Text>
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                Allotment {dateShort(ipo.allotment_date)} · {ipo.registrar?.name ?? "Registrar TBA"}
                {notOutYet ? " · not out yet" : ""}
              </Text>
            </View>
            <Button title="Change" size="sm" variant="ghost" onPress={() => setIpo(null)} />
          </View>

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl }}>
            <Text variant="h3">Family members</Text>
            <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
              {mayAutoCheck(ipo.registrar?.driver)
                ? "Select everyone who applied. Each person gets a separate result."
                : `${ipo.registrar?.name ?? "This registrar"} is checked on its own page. Select everyone who applied and we will open it for each person.`}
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
                    {relationLabel(p.relation) && relationLabel(p.relation) !== p.label ? (
                      <Text variant="caption" color="textFaint" numberOfLines={1}>
                        {relationLabel(p.relation)}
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
                  Add family member
                </Text>
                <Text variant="caption" color="textFaint" numeric>
                  {memberCounter(panCount)}
                </Text>
              </PressableScale>
            ) : (
              <View style={[styles.panRow, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
                <Ionicons name="information-circle-outline" size={20} color={colors.textFaint} />
                <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                  {FAILURE_TEXT.limit}
                </Text>
              </View>
            )}
          </View>

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: 10 }}>
            <Text variant="h3">Optional</Text>
            <TextInput value={appNo} onChangeText={setAppNo} placeholder="Application number" placeholderTextColor={colors.textFaint} style={inputStyle} autoCapitalize="characters" autoCorrect={false} />
            <TextInput value={lots} onChangeText={(t) => setLots(t.replace(/[^0-9]/g, ""))} placeholder="Lots applied" placeholderTextColor={colors.textFaint} style={inputStyle} keyboardType="number-pad" />
            <Text variant="caption" color="textFaint">
              Not required for the check; shown on your tracker for reference.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[styles.footer, { paddingHorizontal: spacing.lg, borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <Divider />
        <Button
          title={notOutYet ? (selected.size > 1 ? `Track ${selected.size} members` : "Track allotment") : selected.size > 1 ? `Check ${selected.size} members` : "Check allotment"}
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

const styles = StyleSheet.create({
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingLeft: 12, borderWidth: 1, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  ipoRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  panRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { height: 46, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  footer: { paddingBottom: 12 },
});
