// Add a family member: name, relation, PAN and the holder's permission. Nothing is saved until the server has
// checked the PAN, the limit and the account.
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";

import { Button, FilterChip, PressableScale, Text } from "@/components/ui";
import { FamilyError, InvalidPanError, PanLimitError, type UserPan } from "@/features/applications/api";
import { canAddMember, cleanName, failureText, memberCounter, RELATIONS, suggestedName, type Relation } from "@/features/applications/family";
import { useAddPan } from "@/features/applications/hooks";
import { isValidPan, normalizePan, panInputHint } from "@/features/applications/pan";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  /** How many members the account has now. */
  count: number;
  onSaved: (member: UserPan) => void;
  onCancel: () => void;
  autoFocus?: boolean;
}

export function MemberForm({ count, onSaved, onCancel, autoFocus }: Props) {
  const { colors, radius, fonts } = useTheme();
  const t = useT();
  const addPan = useAddPan();
  const [relation, setRelation] = useState<Relation>("self");
  const [name, setName] = useState(() => suggestedName("self", t));
  const [nameTouched, setNameTouched] = useState(false);
  const [pan, setPan] = useState("");
  const [showPan, setShowPan] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = !canAddMember(count);
  const validName = cleanName(name);
  const canSave = !full && Boolean(validName) && isValidPan(pan) && confirmed && !addPan.isPending;
  const inputStyle = [styles.input, { borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.text, fontFamily: fonts.regular }];

  const pickRelation = (r: Relation) => {
    setRelation(r);
    setError(null);
    // fill the name from the relation until the user has typed one of their own
    if (!nameTouched) setName(suggestedName(r, t));
  };

  const onSave = useCallback(async () => {
    const label = cleanName(name);
    if (!label) return setError(failureText("invalid_name", t));
    if (!isValidPan(pan)) return setError(failureText("invalid_pan", t));
    if (!confirmed) return setError(failureText("consent", t));
    setError(null);
    try {
      const saved = await addPan.mutateAsync({ label, pan: normalizePan(pan), relation, holderConfirmed: true });
      setPan("");
      setConfirmed(false);
      onSaved(saved);
    } catch (e) {
      setError(failureText(e instanceof FamilyError ? e.kind : e instanceof PanLimitError ? "limit" : e instanceof InvalidPanError ? "invalid_pan" : "failed", t));
    }
  }, [addPan, confirmed, name, onSaved, pan, relation, t]);

  const hint = panInputHint(pan, t);

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.headRow}>
        <Text variant="title" style={{ flex: 1 }}>
          {t("allotment.addMember")}
        </Text>
        <Text variant="caption" color={full ? "warning" : "textFaint"} numeric>
          {memberCounter(count)}
        </Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text variant="caption" color="textMuted">
          {t("allotment.form.relationship")}
        </Text>
        <View style={styles.chips}>
          {RELATIONS.map((r) => (
            <FilterChip key={r.key} label={t(r.labelKey)} selected={relation === r.key} onPress={() => pickRelation(r.key)} />
          ))}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text variant="caption" color="textMuted">
          {t("allotment.form.displayName")}
        </Text>
        <TextInput
          value={name}
          onChangeText={(t) => {
            setName(t);
            setNameTouched(true);
            setError(null);
          }}
          placeholder={relation === "custom" ? t("allotment.form.customPlaceholder") : t("allotment.form.namePlaceholder")}
          placeholderTextColor={colors.textFaint}
          style={inputStyle}
          maxLength={40}
          autoFocus={autoFocus}
          accessibilityLabel={t("allotment.form.displayName")}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text variant="caption" color="textMuted">
          PAN
        </Text>
        <View style={[styles.panWrap, { borderColor: colors.borderStrong, borderRadius: radius.md }]}>
          <TextInput
            value={pan}
            onChangeText={(t) => {
              setPan(normalizePan(t).slice(0, 10));
              setError(null);
            }}
            placeholder="ABCDE1234F"
            placeholderTextColor={colors.textFaint}
            style={[styles.panInput, { color: colors.text, fontFamily: fonts.medium }]}
            autoCapitalize="characters"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            importantForAutofill="no"
            textContentType="none"
            // no suggestions, no learning of what is typed, and it can be hidden while typing
            keyboardType={Platform.OS === "android" && showPan ? "visible-password" : "default"}
            secureTextEntry={!showPan}
            maxLength={10}
            accessibilityLabel="PAN"
          />
          <PressableScale onPress={() => setShowPan((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPan ? t("allotment.form.hidePan") : t("allotment.form.showPan")} style={styles.eye}>
            <Ionicons name={showPan ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
          </PressableScale>
        </View>
        {hint ? (
          <Text variant="caption" color={isValidPan(pan) ? "gain" : "textMuted"}>
            {isValidPan(pan) ? t("allotment.form.panLooksRight") : hint}
          </Text>
        ) : null}
      </View>

      <PressableScale onPress={() => { setConfirmed((v) => !v); setError(null); }} style={styles.consent} accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }}>
        <Ionicons name={confirmed ? "checkbox" : "square-outline"} size={22} color={confirmed ? colors.text : colors.textFaint} />
        <Text variant="bodySm" style={{ flex: 1, lineHeight: 20 }}>
          {t("allotment.consent.holder")}
        </Text>
      </PressableScale>
      <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
        {t("allotment.pan.consent")}
      </Text>

      {error ? (
        <Text variant="bodySm" color="loss" accessibilityRole="alert">
          {error}
        </Text>
      ) : full ? (
        <Text variant="bodySm" color="warning">
          {failureText("limit", t)}
        </Text>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button title={t("allotment.form.saveMember")} size="sm" variant="dark" loading={addPan.isPending} disabled={!canSave} onPress={() => void onSave()} />
        <Button title={t("allotment.cancel")} size="sm" variant="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { height: 46, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  panWrap: { flexDirection: "row", alignItems: "center", height: 46, borderWidth: 1, paddingLeft: 12 },
  panInput: { flex: 1, fontSize: 16, height: 46, letterSpacing: 1 },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 },
});
