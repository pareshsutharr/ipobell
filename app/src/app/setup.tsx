// The last step of onboarding: Be IPO Ready AI sets up the person's dashboard from their answers.
// A clean page: the AI mark in the centre with a loading ring, and under it one short line at a time that fades in
// and out ("Mapping your industry"…). The work behind each line is real: the KPI dashboard's industry, the news
// topics and the alerts. When it is done the app opens on its own.
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { cancelAnimation, Easing, FadeIn, FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Text } from "@/components/ui";
import { AiBrandMark } from "@/features/assistant/AiButton";
import { MAIN_ID } from "@/features/business/companies";
import { readMainSelection, saveSelection } from "@/features/business/useKpi";
import { useSaveNewsPrefs } from "@/features/news/prefs";
import { indiaDay, writeBrief } from "@/features/onboarding/brief";
import type { Answers, OnboardingRole } from "@/features/onboarding/questions";
import { buildSetupPlan, type SetupPlan } from "@/features/onboarding/setup";
import { readSaved } from "@/features/onboarding/store";
import { track } from "@/lib/analytics";
import { useUserId } from "@/lib/auth/hooks";
import { useT, type TranslationKey } from "@/lib/i18n";
import { requestPushPermission } from "@/lib/notifications/push";
import { qk } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

const LINE_MS = 1100;
const GREEN = "#22C55E";
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Saves the alert switches. An older server without the sector filter column still gets the switches. */
async function saveAlerts(userId: string, plan: SetupPlan): Promise<void> {
  const row = { user_id: userId, ...plan.prefs };
  const first = await supabase.from("notification_preferences").upsert(row, { onConflict: "user_id" });
  if (first.error && "filter_sectors" in row) {
    const { filter_sectors: _drop, ...rest } = row;
    await supabase.from("notification_preferences").upsert(rest, { onConflict: "user_id" });
  }
}

export default function SetupScreen() {
  const { colors, mode } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const saveNews = useSaveNewsPrefs();
  const userId = useUserId();
  const params = useLocalSearchParams<{ role?: string }>();
  const role: OnboardingRole = params.role === "business" ? "business" : "investor";

  const [answers, setAnswers] = useState<Answers | null>(null);
  const [line, setLine] = useState(0);
  const [done, setDone] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    void readSaved(userId, role).then((s) => alive && setAnswers(s?.answers ?? {}));
    return () => {
      alive = false;
    };
  }, [userId, role]);

  const plan = useMemo(() => (answers ? buildSetupPlan(role, answers) : null), [answers, role]);
  const lines: TranslationKey[] =
    role === "business"
      ? ["setup.building", "setup.step.industry", "setup.step.kpi", "setup.step.news", "setup.step.alerts", "setup.step.ipos"]
      : ["setup.buildingFeed", "setup.step.industry", "setup.step.news", "setup.step.alerts", "setup.step.iposAll"];

  useEffect(() => {
    if (!plan || started.current) return;
    started.current = true;
    track("setup_start", { role, sectors: plan.sectors.length, alerts: plan.alertsOn });
    const work = (async () => {
      if (!userId) return;
      await Promise.allSettled([
        plan.kpi ? readMainSelection(userId).then((cur) => (cur ? undefined : saveSelection(userId, MAIN_ID, plan.kpi!))) : Promise.resolve(),
        saveNews.mutateAsync({ topics: plan.newsTopics.filter((k) => k !== "ipo"), notify: plan.newsNotify }),
        saveAlerts(userId, plan).then(() => qc.invalidateQueries({ queryKey: qk.prefs(userId) })),
        writeBrief(userId, { lastShown: indiaDay() }),
      ]);
    })();
    void (async () => {
      for (let i = 0; i < lines.length; i++) {
        setLine(i);
        await Promise.all([delay(LINE_MS), i === lines.length - 1 ? Promise.race([work, delay(5000)]) : null]);
      }
      setDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track("setup_done", { role });
      await delay(1300);
      // straight to the home page; the "from" mark stops the owner start screen from moving them to My Business
      router.replace({ pathname: "/", params: { from: "setup" } });
      // asked once the app is open, so a slow or ignored prompt never holds the person here
      if (plan.alertsOn) setTimeout(() => void requestPushPermission().catch(() => false), 900);
    })();
    // lines is derived from role; the run happens once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  const text = done ? t(role === "business" ? "setup.ready" : "setup.readyFeed") : t(lines[line]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]} accessible accessibilityLabel={done ? text : t("setup.a11yWorking")}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <Animated.View entering={FadeIn.duration(400)} style={styles.center}>
        <AgentOrb done={done} />
        <View style={styles.lineBox}>
          <Animated.View key={done ? "done" : line} entering={FadeInUp.delay(220).duration(360)} exiting={FadeOutUp.duration(200)} style={styles.line}>
            <Text variant="bodySm" color={done ? "text" : "textMuted"} align="center" style={done ? { fontWeight: "600" } : undefined}>
              {text}
              {done ? "" : "…"}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** The AI mark inside a turning arc and a soft pulse while it works; a green ring and tick once it is done. */
function AgentOrb({ done }: { done: boolean }) {
  const { colors } = useTheme();
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (done) {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      return;
    }
    spin.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [done, spin, pulse]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.28 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.5 }] }));
  return (
    <View style={styles.orb}>
      {!done ? <Animated.View style={[styles.halo, halo]} /> : null}
      {!done ? (
        <Animated.View style={[styles.arc, { borderColor: colors.border, borderTopColor: palette.discOrange, borderRightColor: palette.discOrange }, ring]} />
      ) : (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.arc, { borderColor: GREEN }]} />
      )}
      <AiBrandMark size={64} />
      {done ? (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.tick, { borderColor: colors.background }]}>
          <Text style={{ color: "#FFFFFF", fontSize: 13, lineHeight: 16, fontWeight: "800" }}>✓</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", paddingHorizontal: 32 },
  orb: { width: 116, height: 116, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 96, height: 96, borderRadius: 48, backgroundColor: palette.discOrange },
  arc: { position: "absolute", width: 100, height: 100, borderRadius: 50, borderWidth: 3 },
  tick: { position: "absolute", bottom: 10, right: 10, width: 26, height: 26, borderRadius: 13, backgroundColor: GREEN, alignItems: "center", justifyContent: "center", borderWidth: 2 },
  line: { position: "absolute", left: 0, right: 0 },
  lineBox: { height: 44, alignSelf: "stretch", minWidth: 260, marginTop: 22, justifyContent: "center", overflow: "hidden" },
});
