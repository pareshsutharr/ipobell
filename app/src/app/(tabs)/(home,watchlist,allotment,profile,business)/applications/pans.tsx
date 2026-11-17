// Family members — add, edit, remove. PANs are stored encrypted; only the last four characters come back.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, Card, EmptyState, ErrorState, FilterChip, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { FamilyError, type UserPan } from "@/features/applications/api";
import { MemberForm } from "@/features/applications/components/MemberForm";
import { SignInRequired } from "@/features/applications/components/SignInRequired";
import { canAddMember, cleanName, FAILURE_TEXT, FAMILY_INTRO, isGuestUser, MAX_FAMILY_PANS, memberCounter, PAN_HOLDER_CONSENT_TEXT, relationLabel, RELATIONS, type Relation } from "@/features/applications/family";
import { useConfirmConsent, useDeletePan, usePans, useUpdatePan } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { dateShort } from "@/lib/format";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function FamilyMembersScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const guest = useAuth((s) => isGuestUser(s.user));
  const pans = usePans();
  const updatePan = useUpdatePan();
  const deletePan = useDeletePan();
  const confirmConsent = useConfirmConsent();

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editRelation, setEditRelation] = useState<Relation | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const count = pans.data?.length ?? 0;
  const canAdd = canAddMember(count) && !guest;

  const startEdit = (p: UserPan) => {
    setEditingId(p.id);
    setEditName(p.label);
    setEditRelation(p.relation);
    setEditError(null);
  };

  const commitEdit = useCallback(async () => {
    if (!editingId) return;
    const label = cleanName(editName);
    if (!label) return setEditError(FAILURE_TEXT.invalid_name);
    try {
      await updatePan.mutateAsync({ id: editingId, label, relation: editRelation });
      setEditingId(null);
    } catch {
      setEditError("Couldn't save the change. Please try again.");
    }
  }, [editingId, editName, editRelation, updatePan]);

  const confirmDelete = (p: UserPan) => {
    Alert.alert("Remove family member?", `${p.label} (${maskPan(p.pan_last4)}) will be deleted, together with the allotment results tracked for this PAN. This cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => deletePan.mutate(p.id, { onError: () => Alert.alert("Couldn't remove", "Please check your connection and try again.") }) },
    ]);
  };

  const askConsent = (p: UserPan) => {
    Alert.alert("Confirm permission", `${p.label} (${maskPan(p.pan_last4)})\n\n${PAN_HOLDER_CONSENT_TEXT}`, [
      { text: "Not now", style: "cancel" },
      { text: "I confirm", onPress: () => confirmConsent.mutate([p.id], { onError: (e) => Alert.alert("Couldn't save", e instanceof FamilyError ? e.message : FAILURE_TEXT.failed) }) },
    ]);
  };

  return (
    <Screen>
      <PageHeader
        title="Family Members"
        subtitle={`${memberCounter(count)} saved`}
        right={!adding && canAdd ? <IconButton icon="add" size={26} accessibilityLabel="Add family member" onPress={() => setAdding(true)} /> : undefined}
      />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, lineHeight: 20 }}>
            {FAMILY_INTRO}
          </Text>

          {guest ? <SignInRequired savedCount={count} /> : null}

          {adding && !guest ? (
            <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
              <Card variant="alt">
                <MemberForm count={count} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} />
              </Card>
            </View>
          ) : null}

          {pans.isLoading ? (
            <ListSkeleton count={3} />
          ) : pans.isError ? (
            <ErrorState onRetry={() => void pans.refetch()} />
          ) : count === 0 && !adding ? (
            guest ? null : (
              <EmptyState icon="people-outline" title="No family members yet" message="Add yourself and the family members who have allowed it, then check everyone's allotment in one go." actionLabel="Add family member" onAction={() => setAdding(true)} />
            )
          ) : (
            (pans.data ?? []).map((p) => {
              const relation = relationLabel(p.relation);
              const editing = editingId === p.id;
              return (
                <View key={p.id} style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
                  <View style={styles.rowTop}>
                    <View style={[styles.avatar, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
                      <Ionicons name={p.relation === "self" ? "person-outline" : "people-outline"} size={18} color={colors.textMuted} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      {editing ? (
                        <TextInput
                          value={editName}
                          onChangeText={(t) => {
                            setEditName(t);
                            setEditError(null);
                          }}
                          onSubmitEditing={() => void commitEdit()}
                          autoFocus
                          maxLength={40}
                          returnKeyType="done"
                          accessibilityLabel="Display name"
                          style={[styles.inlineInput, { color: colors.text, fontFamily: fonts.medium, borderBottomColor: colors.borderStrong }]}
                        />
                      ) : (
                        <Text variant="title" numberOfLines={1}>
                          {p.label}
                        </Text>
                      )}
                      <Text variant="caption" color="textMuted" numeric numberOfLines={1}>
                        {relation && relation !== p.label ? `${relation} · ` : ""}
                        {maskPan(p.pan_last4)}
                        {p.created_at ? ` · Added ${dateShort(p.created_at.slice(0, 10))}` : ""}
                      </Text>
                    </View>
                    {editing ? (
                      <>
                        <IconButton icon="checkmark" accessibilityLabel="Save changes" onPress={() => void commitEdit()} />
                        <IconButton icon="close" size={20} color={colors.textMuted} accessibilityLabel="Cancel editing" onPress={() => setEditingId(null)} />
                      </>
                    ) : guest ? null : (
                      <>
                        <IconButton icon="pencil-outline" size={18} color={colors.textMuted} accessibilityLabel={`Edit ${p.label}`} onPress={() => startEdit(p)} />
                        <IconButton icon="trash-outline" size={18} color={colors.loss} accessibilityLabel={`Remove ${p.label}`} onPress={() => confirmDelete(p)} />
                      </>
                    )}
                  </View>

                  {editing ? (
                    <View style={{ gap: 8, marginTop: 10 }}>
                      <View style={styles.chips}>
                        {RELATIONS.map((r) => (
                          <FilterChip key={r.key} label={r.label} selected={editRelation === r.key} onPress={() => setEditRelation(r.key)} />
                        ))}
                      </View>
                      <Text variant="caption" color={editError ? "loss" : "textFaint"}>
                        {editError ?? "The PAN itself cannot be edited. Remove the member and add again to change it."}
                      </Text>
                    </View>
                  ) : !p.holder_confirmed && !guest ? (
                    <PressableScale onPress={() => askConsent(p)} style={[styles.consent, { backgroundColor: colors.warningSoft, borderRadius: radius.sm }]} accessibilityRole="button" accessibilityLabel={`Confirm permission for ${p.label}`}>
                      <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
                      <Text variant="caption" color="warning" style={{ flex: 1 }}>
                        Permission not confirmed yet. Tap to confirm before the next check.
                      </Text>
                    </PressableScale>
                  ) : null}
                </View>
              );
            })
          )}

          {!guest && count >= MAX_FAMILY_PANS ? (
            <Text variant="caption" color="warning" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
              {FAILURE_TEXT.limit}
            </Text>
          ) : null}

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: 10 }}>
            {!guest && !adding && canAdd && count > 0 ? <Button title="Add family member" variant="secondary" icon="person-add-outline" onPress={() => setAdding(true)} /> : null}
            {!guest ? (
              <PressableScale onPress={() => router.push("/applications/add")} style={[styles.cta, { borderColor: colors.borderStrong, borderRadius: radius.md }]} accessibilityRole="button">
                <Ionicons name="ribbon-outline" size={18} color={colors.text} />
                <Text variant="label" style={{ flex: 1 }}>
                  Check allotment for an IPO
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            ) : null}
            <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
              {"PANs are encrypted on our servers and used only to look up allotment status with the IPO's registrar for IPOs you choose. Removing a member deletes the PAN and its results."}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  inlineInput: { fontSize: 15, paddingVertical: 2, borderBottomWidth: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  consent: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8, marginTop: 10 },
  cta: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderWidth: 1 },
});
