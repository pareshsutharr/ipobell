// The last step of onboarding: Be IPO Ready AI builds the person's dashboard from their answers. Each line is real
// work (the KPI dashboard's industry, the news topics, the alerts, a count of live IPOs in their industries), shown
// one after another so the person sees what was set up for them.
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, GradientFill, Text } from "@/components/ui";
import { AiBrandMark } from "@/features/assistant/AiButton";
import { MAIN_ID } from "@/features/business/companies";
import { say } from "@/features/business/kpi";
import { sectorLabel } from "@/features/business/tools";
import { readMainSelection, saveSelection } from "@/features/business/useKpi";
import { fetchIpos, fetchIposBySector } from "@/features/ipos/api";
import { useSaveNewsPrefs } from "@/features/news/prefs";
import { topicShort } from "@/features/news/topics";
import { indiaDay, writeBrief } from "@/features/onboarding/brief";
import type { Answers, OnboardingRole } from "@/features/onboarding/questions";
import { buildSetupPlan, kpiNames, type SetupPlan } from "@/features/onboarding/setup";
import { readSaved } from "@/features/onboarding/store";
import { track } from "@/lib/analytics";
import { useUserId } from "@/lib/auth/hooks";
import { useT, type Translate, type TranslationKey } from "@/lib/i18n";
import { requestPushPermission } from "@/lib/notifications/push";
import { qk } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

type StepId = "profile" | "industry" | "kpi" | "news" | "alerts" | "ipos";
interface Counts {
  open: number;
  upcoming: number;
}

const STEP_ICONS: Record<StepId, keyof typeof Ionicons.glyphMap> = {
  profile: "person-outline",
  industry: "git-network-outline",
  kpi: "stats-chart-outline",
  news: "newspaper-outline",
  alerts: "notifications-outline",
  ipos: "rocket-outline",
};
const STEP_MS = 720;
const GREEN = "#3DDC97";
const WHITE_SOFT = "rgba(255,255,255,0.72)";
const WHITE_FAINT = "rgba(255,255,255,0.45)";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Live IPO counts: in the person's industries for an owner, across the market otherwise. Zero when unavailable. */
async function liveCounts(sectors: string[]): Promise<Counts> {
  try {
    if (sectors.length) {
      const pages = await Promise.all(sectors.slice(0, 4).flatMap((s) => [fetchIposBySector(s, "open", 0, 1), fetchIposBySector(s, "upcoming", 0, 1)]));
      return pages.reduce((c, p, i) => (i % 2 ? { ...c, upcoming: c.upcoming + p.total } : { ...c, open: c.open + p.total }), { open: 0, upcoming: 0 });
    }
    const [open, upcoming] = await Promise.all([fetchIpos("open", { limit: 60 }), fetchIpos("upcoming", { limit: 60 })]);
    return { open: open.length, upcoming: upcoming.length };
  } catch {
    return { open: 0, upcoming: 0 };
  }
}

/** Saves the alert switches. An older server without the sector filter column still gets the switches. */
async function saveAlerts(userId: string, plan: SetupPlan): Promise<void> {
  const row = { user_id: userId, ...plan.prefs };
  const first = await supabase.from("notification_preferences").upsert(row, { onConflict: "user_id" });
  if (first.error && "filter_sectors" in row) {
    const { filter_sectors: _drop, ...rest } = row;
    await supabase.from("notification_preferences").upsert(rest, { onConflict: "user_id" });
  }
}

function detailFor(id: StepId, role: OnboardingRole, a: Answers, plan: SetupPlan, counts: Counts | null, t: Translate): string {
  switch (id) {
    case "profile": {
      const who = role === "business" && a.business_role ? t(`shell.onb.choice.business_role.${a.business_role}` as TranslationKey) : a.experience ? t(`shell.onb.choice.experience.${a.experience}` as TranslationKey) : null;
      return [a.name, who, a.company_name].filter(Boolean).join(" · ");
    }
    case "industry":
      return plan.sectors.length ? plan.sectors.map((s) => sectorLabel(t, s)).join(" · ") : t("setup.detail.allIndustries");
    case "kpi": {
      const names = kpiNames(plan.kpi).slice(0, 3).map((l) => say(t, l));
      return names.length ? names.join(" · ") : t("setup.detail.kpiLater");
    }
    case "news":
      return plan.newsTopics.map((k) => topicShort(k, t)).join(" · ");
    case "alerts":
      return plan.alertsOn ? t("setup.detail.alertsOn", { n: plan.alertsOn }) : t("setup.detail.alertsOff");
    case "ipos":
      return counts ? t("setup.detail.ipos", { open: counts.open, upcoming: counts.upcoming }) : "";
  }
}

export default function SetupScreen() {
  const { fonts } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const saveNews = useSaveNewsPrefs();
  const userId = useUserId();
  const params = useLocalSearchParams<{ role?: string; edit?: string }>();
  const role: OnboardingRole = params.role === "business" ? "business" : "investor";

  const [answers, setAnswers] = useState<Answers | null>(null);
  const [active, setActive] = useState(-1);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [ready, setReady] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    void readSaved(userId, role).then((s) => alive && setAnswers(s?.answers ?? {}));
    return () => {
      alive = false;
    };
  }, [userId, role]);

  const plan = useMemo(() => (answers ? buildSetupPlan(role, answers) : null), [answers, role]);
  const steps: StepId[] = role === "business" ? ["profile", "industry", "kpi", "news", "alerts", "ipos"] : ["profile", "industry", "news", "alerts", "ipos"];

  useEffect(() => {
    if (!plan || !answers || started.current) return;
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
    const countsP = liveCounts(plan.sectors).then((c) => {
      setCounts(c);
      return c;
    });
    void (async () => {
      for (let i = 0; i < steps.length; i++) {
        setActive(i);
        await Promise.all([delay(STEP_MS), steps[i] === "ipos" ? countsP : null, i === steps.length - 1 ? work : null]);
        Haptics.selectionAsync().catch(() => undefined);
      }
      setActive(steps.length);
      await delay(350);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setReady(true);
      track("setup_done", { role });
    })();
    // steps is derived from role; the run happens once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, answers]);

  const open = async () => {
    if (plan?.alertsOn) await requestPushPermission().catch(() => false);
    router.replace(role === "business" ? "/my-business" : "/");
  };

  const progress = Math.max(0, Math.min(1, (active + (ready ? 1 : 0.5)) / steps.length));
  const headline = ready
    ? role === "business"
      ? answers?.name
        ? t("setup.readyName", { name: answers.name.split(" ")[0] })
        : t("setup.ready")
      : t("setup.readyFeed")
    : role === "business"
      ? answers?.company_name
        ? t("setup.buildingFor", { company: answers.company_name })
        : t("setup.building")
      : t("setup.buildingFeed");

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <GradientFill from={palette.navy900} to={palette.navy950} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + (ready ? 110 : 24), paddingHorizontal: 22 }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: "center" }} accessible accessibilityLabel={ready ? headline : t("setup.a11yWorking")}>
          <AgentOrb done={ready} />
          <Text variant="caption" style={[styles.tag, { fontFamily: fonts.bold }]}>
            BE IPO READY AI · {t("setup.agentTag")}
          </Text>
          <Animated.View key={ready ? "ready" : "work"} entering={FadeIn.duration(300)}>
            <Text variant="display" align="center" style={styles.headline}>
              {headline}
            </Text>
            {ready && plan ? (
              <Text variant="body" align="center" style={{ color: WHITE_SOFT, marginTop: 8, lineHeight: 22 }}>
                {role === "business" && plan.sectors[0] ? t("setup.readySub", { sector: sectorLabel(t, plan.sectors[0]) }) : t("setup.readySubFeed")}
              </Text>
            ) : null}
          </Animated.View>
        </View>

        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
        </View>

        {ready && plan ? (
          <Animated.View entering={FadeInDown.duration(380)} style={styles.stats}>
            {role === "business" ? <Stat value={kpiNames(plan.kpi).length || "—"} label={t("setup.stat.kpis")} /> : null}
            <Stat value={plan.newsTopics.length} label={t("setup.stat.topics")} />
            <Stat value={plan.alertsOn} label={t("setup.stat.alerts")} />
            <Stat value={counts ? counts.open + counts.upcoming : 0} label={t("setup.stat.ipos")} />
          </Animated.View>
        ) : null}

        <View style={styles.card}>
          {plan && answers
            ? steps.map((id, i) =>
                i <= active ? (
                  <Animated.View key={id} entering={FadeInDown.duration(260)} style={styles.row}>
                    <View style={[styles.rowIcon, i < active ? styles.rowDone : null]}>
                      {i < active ? <Ionicons name="checkmark" size={16} color={palette.navy950} /> : <ActivityIndicator size="small" color={palette.gold} />}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Ionicons name={STEP_ICONS[id]} size={14} color={palette.gold} />
                        <Text variant="title" style={{ color: "#FFFFFF" }} numberOfLines={1}>
                          {t(id === "ipos" && role === "investor" ? "setup.step.iposAll" : (`setup.step.${id}` as TranslationKey))}
                        </Text>
                      </View>
                      {i < active || (id === "ipos" && counts) ? (
                        <Text variant="caption" style={{ color: WHITE_FAINT, marginTop: 3, lineHeight: 17 }} numberOfLines={2}>
                          {detailFor(id, role, answers, plan, counts, t)}
                        </Text>
                      ) : null}
                    </View>
                  </Animated.View>
                ) : null,
              )
            : null}
        </View>

      </ScrollView>
      {ready ? (
        <Animated.View entering={FadeInDown.delay(150).duration(380)} style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
          <Button title={role === "business" ? t("setup.open") : t("setup.openFeed")} variant="gold" size="lg" fullWidth iconRight="arrow-forward" onPress={() => void open()} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The AI mark inside a turning gold arc and a soft pulse while it works; a green tick once it is done. */
function AgentOrb({ done }: { done: boolean }) {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (done) {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      return;
    }
    spin.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [done, spin, pulse]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.4 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.45 }] }));
  return (
    <View style={styles.orb}>
      {!done ? <Animated.View style={[styles.halo, halo]} /> : null}
      {!done ? <Animated.View style={[styles.arc, ring]} /> : <View style={[styles.arc, { borderColor: GREEN }]} />}
      <AiBrandMark size={68} />
      {done ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.tick}>
          <Ionicons name="checkmark" size={16} color={palette.navy950} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="numMd" numeric style={{ color: "#FFFFFF" }}>
        {value}
      </Text>
      <Text variant="caption" align="center" style={{ color: WHITE_FAINT, lineHeight: 15 }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.navy950 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 22, paddingTop: 14, backgroundColor: "rgba(7,23,46,0.94)", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" },
  orb: { width: 120, height: 120, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 100, height: 100, borderRadius: 50, backgroundColor: palette.discOrange },
  arc: { position: "absolute", width: 104, height: 104, borderRadius: 52, borderWidth: 3, borderColor: "rgba(255,255,255,0.08)", borderTopColor: palette.gold, borderRightColor: palette.gold },
  tick: { position: "absolute", bottom: 10, right: 10, width: 26, height: 26, borderRadius: 13, backgroundColor: GREEN, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: palette.navy950 },
  tag: { color: palette.gold, letterSpacing: 1.2, marginTop: 14 },
  headline: { color: "#FFFFFF", fontSize: 26, lineHeight: 33, marginTop: 10 },
  bar: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.1)", marginTop: 22, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2, backgroundColor: palette.gold },
  stats: { flexDirection: "row", gap: 8, marginTop: 18 },
  stat: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.07)", alignItems: "center", gap: 2 },
  card: { marginTop: 18, borderRadius: 18, padding: 14, gap: 14, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", minHeight: 80 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  rowIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  rowDone: { backgroundColor: GREEN },
});
