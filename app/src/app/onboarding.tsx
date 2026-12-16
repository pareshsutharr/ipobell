// The short setup after sign-up: one question per screen, a progress bar, back, and "skip for now".
// Six steps for a business owner, three for an investor. Also opened from Profile to change the answers.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";

import { Button, PressableScale, Screen, Text } from "@/components/ui";
import { submitLead } from "@/features/business/leads";
import { cleanAnswers, enquiryMessage, enquiryPayload, stepProblemCode, stepsFor, type Answers, type Choice, type OnboardingRole, type Step } from "@/features/onboarding/questions";
import { readSaved, saveAnswers } from "@/features/onboarding/store";
import { track } from "@/lib/analytics";
import { useProfile, useUserId } from "@/lib/auth/hooks";
import { useT, type Translate, type TranslationKey } from "@/lib/i18n";
import { requestPushPermission } from "@/lib/notifications/push";
import { useTheme } from "@/lib/theme/ThemeProvider";

type Draft = Record<string, unknown>;

/** A choice's label and hint in the person's language. Sector names are data and stay as they are. */
function choiceText(step: Step, c: Choice, t: Translate): { label: string; hint?: string } {
  if (step.key === "sector") return { label: c.label, hint: c.hint };
  const base = `shell.onb.choice.${step.key}.${c.value}`;
  return { label: t(base as TranslationKey), hint: c.hint ? t(`${base}.hint` as TranslationKey) : undefined };
}

export default function OnboardingScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ role?: string; edit?: string }>();
  const role: OnboardingRole = params.role === "business" ? "business" : "investor";
  const editing = params.edit === "1";
  const userId = useUserId();
  const profile = useProfile();
  const steps = useMemo(() => stepsFor(role), [role]);

  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Start from what was answered before (when editing, or after an interrupted setup) and what the profile has.
  useEffect(() => {
    let alive = true;
    void readSaved(userId, role).then((saved) => {
      if (!alive) return;
      setDraft((d) => ({ ...(saved?.answers ?? {}), ...d }));
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [userId, role]);
  const [prefilled, setPrefilled] = useState(false);
  if (!prefilled && loaded && profile.data) {
    setPrefilled(true);
    const p = profile.data;
    setDraft((d) => ({
      ...d,
      company_name: d.company_name ?? p.company_name ?? undefined,
      city: d.city ?? p.city ?? undefined,
      phone: d.phone ?? p.phone ?? undefined,
      name: d.name ?? (p.display_name && !/^guest/i.test(p.display_name) ? p.display_name : undefined),
    }));
  }

  useEffect(() => {
    track("onboarding_start", { role, editing });
  }, [role, editing]);

  const step = steps[index];
  const last = index === steps.length - 1;
  const set = (key: string, value: unknown) => {
    setError(null);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const leave = useCallback(
    async (answers: Answers, how: "finished" | "skipped") => {
      await saveAnswers(userId, role, answers, true);
      track(how === "finished" ? "onboarding_complete" : "onboarding_skip", { role, step: steps[index]?.key ?? null, answered: Object.keys(answers).length });
      if (editing) return router.canGoBack() ? router.back() : router.replace("/");
      try {
        await requestPushPermission();
      } catch {
        // never block entry on the permission prompt
      }
      // a business owner lands on the tools made for them; an investor on the IPO list
      router.replace(role === "business" ? "/my-business" : "/");
    },
    [userId, role, steps, index, editing],
  );

  const finish = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    const answers = cleanAnswers(role, draft);
    if (role === "business" && answers.wants_call && answers.phone) {
      // Only when the person ticked the box: the team gets an enquiry, as from any other form in the app.
      await submitLead({ name: answers.name ?? "", phone: answers.phone, email: "", company: answers.company_name ?? "", source: "business-hub", message: enquiryMessage(answers), payload: enquiryPayload(answers) })
        .then(() => track("lead_submit", { source: "business-hub", tool: "book_call", has_phone: true, from: "onboarding" }))
        .catch(() => undefined); // the answers are still saved; the person can book a call from the Get Listed tab
    }
    await leave(answers, "finished");
    setBusy(false);
  }, [busy, role, draft, leave]);

  const next = useCallback(
    (d: Draft = draft) => {
      const problem = stepProblemCode(step, d);
      if (problem) return setError(t(`shell.onb.problem.${problem}`));
      setError(null);
      track("onboarding_step", { role, step: step.key });
      if (last) return void finish();
      setIndex((i) => i + 1);
    },
    [draft, step, last, role, finish, t],
  );

  // One tap answers a single-choice question and moves on by itself, after a moment so the choice is seen.
  const pick = (value: string) => {
    if (step.kind === "multi") {
      const cur = Array.isArray(draft[step.key]) ? (draft[step.key] as string[]) : [];
      return set(step.key, cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]);
    }
    set(step.key, value);
    const nextDraft = { ...draft, [step.key]: value };
    setTimeout(() => next(nextDraft), 220);
  };

  const back = () => {
    setError(null);
    if (index > 0) return setIndex((i) => i - 1);
    if (editing) return router.canGoBack() ? router.back() : router.replace("/");
    router.replace("/choose-role");
  };

  const skip = async () => {
    if (busy) return;
    setBusy(true);
    await leave(cleanAnswers(role, draft), "skipped");
    setBusy(false);
  };

  const inputStyle = [styles.input, { borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.text, fontFamily: fonts.regular, backgroundColor: colors.surface }];
  const nameMissing = role === "business" && step.key === "contact" && draft.wants_call === true && !(typeof draft.name === "string" && draft.name.trim().length >= 2);

  return (
    <Screen edges={["top", "bottom"]}>
      {/* Top bar: back, progress, skip */}
      <View style={[styles.top, { paddingHorizontal: spacing.lg }]}>
        <PressableScale onPress={back} hitSlop={10} accessibilityRole="button" accessibilityLabel={index > 0 ? t("shell.onb.prevQuestion") : t("shell.common.goBack")} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, gap: 6 }} accessible accessibilityLabel={t("shell.onb.questionOf", { n: index + 1, total: steps.length })}>
          <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
            <View style={[styles.fill, { backgroundColor: colors.brand, width: `${((index + 1) / steps.length) * 100}%` }]} />
          </View>
          <Text variant="caption" color="textFaint" numeric>
            {t("shell.onb.nOf", { n: index + 1, total: steps.length })}
          </Text>
        </View>
        <PressableScale onPress={() => void skip()} hitSlop={10} disabled={busy} accessibilityRole="button" accessibilityLabel={t("shell.onb.skipForNow")} style={styles.skip}>
          <Text variant="label" color="textMuted">
            {editing ? t("shell.common.close") : t("shell.onb.skip")}
          </Text>
        </PressableScale>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Animated.View key={step.key} entering={FadeInRight.duration(220)}>
            <Text variant="display" style={{ fontSize: 26, lineHeight: 33 }}>
              {t(`shell.onb.step.${step.key}.title`)}
            </Text>
            <Text variant="body" color="textMuted" style={{ marginTop: 8, lineHeight: 22 }}>
              {t(`shell.onb.step.${step.key}.help`)}
            </Text>

            <View style={{ marginTop: 22, gap: 10 }}>
              {step.kind === "single" || step.kind === "multi" ? <Choices step={step} draft={draft} onPick={pick} /> : null}

              {step.kind === "company" ? (
                <>
                  <Field label={t("shell.onb.companyName")}>
                    <TextInput value={String(draft.company_name ?? "")} onChangeText={(v) => set("company_name", v)} placeholder={t("shell.onb.companyPh")} placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={120} autoCapitalize="words" returnKeyType="next" accessibilityLabel={t("shell.onb.companyName")} />
                  </Field>
                  <Field label={t("shell.onb.cityOptional")}>
                    <TextInput value={String(draft.city ?? "")} onChangeText={(v) => set("city", v)} placeholder={t("shell.onb.cityPh")} placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={60} autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => next()} accessibilityLabel={t("shell.onb.city")} />
                  </Field>
                </>
              ) : null}

              {step.kind === "contact" ? (
                <>
                  <Field label={t("shell.signIn.yourName")}>
                    <TextInput value={String(draft.name ?? "")} onChangeText={(v) => set("name", v)} placeholder={t("shell.signIn.fullName")} placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={80} autoCapitalize="words" autoComplete="name" textContentType="name" accessibilityLabel={t("shell.signIn.yourName")} />
                  </Field>
                  <Field label={t("shell.onb.mobileOptional")}>
                    <TextInput value={String(draft.phone ?? "")} onChangeText={(v) => set("phone", v.replace(/[^0-9+ ]/g, "").slice(0, 16))} placeholder={t("shell.onb.mobilePh")} placeholderTextColor={colors.textFaint} style={inputStyle} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} accessibilityLabel={t("shell.onb.mobile")} />
                  </Field>
                  <PressableScale onPress={() => set("wants_call", draft.wants_call !== true)} style={[styles.consent, { borderColor: draft.wants_call === true ? colors.brand : colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]} accessibilityRole="checkbox" accessibilityState={{ checked: draft.wants_call === true }}>
                    <Ionicons name={draft.wants_call === true ? "checkbox" : "square-outline"} size={22} color={draft.wants_call === true ? colors.brand : colors.textFaint} />
                    <Text variant="bodySm" style={{ flex: 1, lineHeight: 20 }}>
                      {t("shell.onb.callConsent")}
                    </Text>
                  </PressableScale>
                  <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
                    {t("shell.onb.contactNote")}
                  </Text>
                </>
              ) : null}
            </View>

            {error || nameMissing ? (
              <Text variant="bodySm" color="loss" style={{ marginTop: 14 }} accessibilityRole="alert">
                {error ?? t("shell.onb.nameMissing")}
              </Text>
            ) : null}
          </Animated.View>
        </ScrollView>

        {/* A tap on an answer moves on by itself, so single-choice questions need no button */}
        {step.kind === "single" && !last ? (
          <View style={[styles.footer, styles.tapHint, { paddingHorizontal: spacing.xl, backgroundColor: colors.background }]}>
            <Ionicons name="hand-left-outline" size={14} color={colors.textFaint} />
            <Text variant="caption" color="textFaint">
              {t("shell.onb.tapHint")}
            </Text>
          </View>
        ) : (
          <View style={[styles.footer, { paddingHorizontal: spacing.xl, borderTopColor: colors.border, backgroundColor: colors.background }]}>
            <Button
            title={last ? (editing ? t("shell.onb.save") : role === "business" ? t("shell.onb.finishTools") : t("shell.onb.finish")) : t("shell.onb.continue")}
            variant="dark"
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy || nameMissing || (step.kind !== "contact" && step.kind !== "company" && Boolean(stepProblemCode(step, draft)))}
            onPress={() => next()}
            iconRight={last ? undefined : "arrow-forward"}
          />
          {last && role === "business" && !editing && draft.wants_call !== true ? (
            <Text variant="caption" color="textFaint" align="center" style={{ marginTop: 8 }}>
              {t("shell.onb.noCall")}
            </Text>
          ) : null}
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );

}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Choices({ step, draft, onPick }: { step: Step; draft: Draft; onPick: (value: string) => void }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const multi = step.kind === "multi";
  const selected = (value: string) => (multi ? Array.isArray(draft[step.key]) && (draft[step.key] as string[]).includes(value) : draft[step.key] === value);
  return (
    <View style={{ gap: 10 }} accessibilityRole={multi ? undefined : "radiogroup"}>
      {(step.choices ?? []).map((c) => {
        const on = selected(c.value);
        const { label, hint } = choiceText(step, c, t);
        return (
          <PressableScale
            key={c.value}
            onPress={() => onPick(c.value)}
            accessibilityRole={multi ? "checkbox" : "radio"}
            accessibilityState={multi ? { checked: on } : { selected: on }}
            accessibilityLabel={hint ? `${label}. ${hint}` : label}
            style={[styles.choice, { borderRadius: radius.md, borderColor: on ? colors.brand : colors.border, backgroundColor: on ? colors.brandSoft : colors.surface }]}
          >
            <Ionicons name={multi ? (on ? "checkbox" : "square-outline") : on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.brand : colors.textFaint} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="title" numberOfLines={2}>
                {label}
              </Text>
              {hint ? (
                <Text variant="caption" color="textMuted" numberOfLines={2}>
                  {hint}
                </Text>
              ) : null}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 8, paddingBottom: 6 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  skip: { minWidth: 48, height: 40, alignItems: "flex-end", justifyContent: "center" },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  input: { height: 50, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  choice: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 1, minHeight: 56 },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, borderWidth: 1, marginTop: 4 },
  footer: { paddingTop: 12, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth },
  tapHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderTopWidth: 0 },
});
