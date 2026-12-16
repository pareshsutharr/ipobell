// Family members — add, edit, remove. PANs are stored encrypted; only the last four characters come back.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, Card, EmptyState, ErrorState, FilterChip, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { FamilyError, type UserPan } from "@/features/applications/api";
import { MemberForm } from "@/features/applications/components/MemberForm";
import { SignInRequired } from "@/features/applications/components/SignInRequired";
import { canAddMember, cleanName, failureText, isGuestUser, MAX_FAMILY_PANS, memberCounter, relationLabel, RELATIONS, type Relation } from "@/features/applications/family";
import { useConfirmConsent, useDeletePan, usePans, useUpdatePan } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { dateShort } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function FamilyMembersScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const t = useT();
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
    if (!label) return setEditError(failureText("invalid_name", t));
    try {
      await updatePan.mutateAsync({ id: editingId, label, relation: editRelation });
      setEditingId(null);
    } catch {
      setEditError(t("allotment.pans.saveChangeFailed"));
    }
  }, [editingId, editName, editRelation, updatePan, t]);

  const confirmDelete = (p: UserPan) => {
    Alert.alert(t("allotment.pans.removeTitle"), t("allotment.pans.removeBody", { member: `${p.label} (${maskPan(p.pan_last4)})` }), [
      { text: t("allotment.cancel"), style: "cancel" },
      { text: t("allotment.remove"), style: "destructive", onPress: () => deletePan.mutate(p.id, { onError: () => Alert.alert(t("allotment.pans.couldNotRemove"), t("allotment.pans.checkConnection")) }) },
    ]);
  };

  const askConsent = (p: UserPan) => {
    Alert.alert(t("allotment.consent.title"), `${p.label} (${maskPan(p.pan_last4)})\n\n${t("allotment.consent.holder")}`, [
      { text: t("allotment.consent.notNow"), style: "cancel" },
      { text: t("allotment.consent.iConfirm"), onPress: () => confirmConsent.mutate([p.id], { onError: (e) => Alert.alert(t("allotment.alert.couldNotSave"), failureText(e instanceof FamilyError ? e.kind : "failed", t)) }) },
    ]);
  };

  return (
    <Screen>
      <PageHeader
        title={t("allotment.pans.title")}
        subtitle={t("allotment.pans.savedCount", { count: memberCounter(count) })}
        right={!adding && canAdd ? <IconButton icon="add" size={26} accessibilityLabel={t("allotment.addMember")} onPress={() => setAdding(true)} /> : undefined}
      />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, lineHeight: 20 }}>
            {t("allotment.family.intro")}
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
              <EmptyState icon="people-outline" title={t("allotment.pans.emptyTitle")} message={t("allotment.pans.emptyBody")} actionLabel={t("allotment.addMember")} onAction={() => setAdding(true)} />
            )
          ) : (
            (pans.data ?? []).map((p) => {
              const relation = relationLabel(p.relation, t);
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
                          accessibilityLabel={t("allotment.form.displayName")}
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
                        {p.created_at ? ` · ${t("allotment.pans.added", { date: dateShort(p.created_at.slice(0, 10)) })}` : ""}
                      </Text>
                    </View>
                    {editing ? (
                      <>
                        <IconButton icon="checkmark" accessibilityLabel={t("allotment.pans.saveChanges")} onPress={() => void commitEdit()} />
                        <IconButton icon="close" size={20} color={colors.textMuted} accessibilityLabel={t("allotment.pans.cancelEditing")} onPress={() => setEditingId(null)} />
                      </>
                    ) : guest ? null : (
                      <>
                        <IconButton icon="pencil-outline" size={18} color={colors.textMuted} accessibilityLabel={t("allotment.pans.editMember", { name: p.label })} onPress={() => startEdit(p)} />
                        <IconButton icon="trash-outline" size={18} color={colors.loss} accessibilityLabel={t("allotment.pans.removeMember", { name: p.label })} onPress={() => confirmDelete(p)} />
                      </>
                    )}
                  </View>

                  {editing ? (
                    <View style={{ gap: 8, marginTop: 10 }}>
                      <View style={styles.chips}>
                        {RELATIONS.map((r) => (
                          <FilterChip key={r.key} label={t(r.labelKey)} selected={editRelation === r.key} onPress={() => setEditRelation(r.key)} />
                        ))}
                      </View>
                      <Text variant="caption" color={editError ? "loss" : "textFaint"}>
                        {editError ?? t("allotment.pans.panNotEditable")}
                      </Text>
                    </View>
                  ) : !p.holder_confirmed && !guest ? (
                    <PressableScale onPress={() => askConsent(p)} style={[styles.consent, { backgroundColor: colors.warningSoft, borderRadius: radius.sm }]} accessibilityRole="button" accessibilityLabel={t("allotment.pans.confirmFor", { name: p.label })}>
                      <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
                      <Text variant="caption" color="warning" style={{ flex: 1 }}>
                        {t("allotment.pans.notConfirmed")}
                      </Text>
                    </PressableScale>
                  ) : null}
                </View>
              );
            })
          )}

          {!guest && count >= MAX_FAMILY_PANS ? (
            <Text variant="caption" color="warning" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
              {failureText("limit", t)}
            </Text>
          ) : null}

          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: 10 }}>
            {!guest && !adding && canAdd && count > 0 ? <Button title={t("allotment.addMember")} variant="secondary" icon="person-add-outline" onPress={() => setAdding(true)} /> : null}
            {!guest ? (
              <PressableScale onPress={() => router.push("/applications/add")} style={[styles.cta, { borderColor: colors.borderStrong, borderRadius: radius.md }]} accessibilityRole="button">
                <Ionicons name="ribbon-outline" size={18} color={colors.text} />
                <Text variant="label" style={{ flex: 1 }}>
                  {t("allotment.checkForIpo")}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            ) : null}
            <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
              {t("allotment.pans.privacy")}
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
