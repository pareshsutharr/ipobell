// The morning brief: shown once a day when the app opens. A founder-style welcome, today's IPOs and news for the
// person's industries, their stories, and short guides. "Skip" or the button leads into the app.
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, GradientFill, PressableScale, Skeleton, Text } from "@/components/ui";
import { AiBrandMark } from "@/features/assistant/AiButton";
import { greetingFor } from "@/features/business/greeting";
import { sectorLabel } from "@/features/business/tools";
import { fetchIpos, fetchIposBySector } from "@/features/ipos/api";
import { fetchNews } from "@/features/news/api";
import { shortAgo } from "@/features/news/news";
import { topicForSector } from "@/features/news/topics";
import { firstName, readBrief, writeBrief } from "@/features/onboarding/brief";
import { readSaved } from "@/features/onboarding/store";
import { usePerspective } from "@/features/perspective/store";
import { StoryRing } from "@/features/stories/StoryRing";
import { track } from "@/lib/analytics";
import { useProfile, useUserId } from "@/lib/auth/hooks";
import { useLanguage, useT, type TranslationKey } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";
import { useTheme } from "@/lib/theme/ThemeProvider";

const LOCALES: Record<string, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN", mr: "mr-IN" };
const safe = <T,>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

interface Ipo {
  slug: string;
  name: string;
  display_name: string | null;
  status: string;
}

export default function BriefScreen() {
  const { colors, radius } = useTheme();
  const t = useT();
  const lang = useLanguage((s) => s.lang);
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const profile = useProfile();
  const business = usePerspective((s) => s.perspective) === "business";
  const role = business ? "business" : "investor";

  const saved = useQuery({ queryKey: ["brief", "answers", userId, role], queryFn: () => readSaved(userId, role), staleTime: 60_000 });
  const answers = saved.data?.answers;
  const sector = business ? answers?.sector : answers?.follow?.[0];
  const realSector = sector && sector !== "Other" ? sector : null;
  const topic = (realSector && topicForSector(realSector)) || (business ? "sme" : "ipo");

  const news = useQuery({ queryKey: ["brief", "news", topic], enabled: saved.isFetched, staleTime: 10 * 60_000, queryFn: () => fetchNews(topic) });
  const ipos = useQuery({
    queryKey: ["brief", "ipos", realSector],
    enabled: saved.isFetched,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<{ open: Ipo[]; upcoming: Ipo[] }> => {
      if (realSector) {
        const [o, u] = await Promise.all([fetchIposBySector(realSector, "open", 0, 6).catch(() => ({ rows: [] })), fetchIposBySector(realSector, "upcoming", 0, 6).catch(() => ({ rows: [] }))]);
        return { open: o.rows as Ipo[], upcoming: u.rows as Ipo[] };
      }
      const [o, u] = await Promise.all([safe(fetchIpos("open", { limit: 6 })), safe(fetchIpos("upcoming", { limit: 6 }))]);
      return { open: o as Ipo[], upcoming: u as Ipo[] };
    },
  });

  const [daily, setDaily] = useState(true);
  useEffect(() => {
    if (userId) void readBrief(userId).then((s) => setDaily(!s.off));
    track("brief_open", { role });
  }, [userId, role]);
  const toggleDaily = (on: boolean) => {
    setDaily(on);
    if (userId) void writeBrief(userId, { off: !on });
    track("brief_daily", { on });
  };

  const leave = (how: "skip" | "open") => {
    track("brief_leave", { how });
    if (router.canGoBack()) router.back();
    else router.replace(business ? "/my-business" : "/");
  };
  const go = (path: string) => {
    track("brief_tap", { path });
    router.push(path as never);
  };

  const now = new Date();
  const name = firstName(answers?.name ?? profile.data?.display_name);
  const greeting = greetingFor(now.getHours(), t);
  const dateLine = (() => {
    try {
      return now.toLocaleDateString(LOCALES[lang] ?? "en-IN", { weekday: "long", day: "numeric", month: "long" });
    } catch {
      return now.toDateString();
    }
  })();
  const todayNews = (news.data ?? []).slice(0, 4);
  const iposList = [...(ipos.data?.open ?? []), ...(ipos.data?.upcoming ?? [])].slice(0, 8);

  const guides: { icon: keyof typeof Ionicons.glyphMap; title: TranslationKey; sub: TranslationKey; path: string }[] = business
    ? [
        { icon: "sparkles-outline", title: "brief.guide.ai", sub: "brief.guide.aiSub", path: "/assistant" },
        { icon: "stats-chart-outline", title: "brief.guide.dashboard", sub: "brief.guide.dashboardSub", path: "/my-business" },
        { icon: "checkmark-done-outline", title: "brief.guide.readiness", sub: "brief.guide.readinessSub", path: "/business/readiness" },
        { icon: "calendar-outline", title: "brief.guide.calendar", sub: "brief.guide.calendarSub", path: "/calendar" },
      ]
    : [
        { icon: "sparkles-outline", title: "brief.guide.ai", sub: "brief.guide.aiSub", path: "/assistant" },
        { icon: "calendar-outline", title: "brief.guide.calendar", sub: "brief.guide.calendarSub", path: "/calendar" },
        { icon: "ribbon-outline", title: "brief.guide.allotment", sub: "brief.guide.allotmentSub", path: "/allotment" },
      ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {/* The welcome band */}
        <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
          <GradientFill from={palette.navy900} to={palette.navy950} />
          <View style={styles.heroTop}>
            <View style={styles.agentPill}>
              <AiBrandMark size={22} />
              <Text variant="caption" style={{ color: palette.gold, fontWeight: "700" }}>
                Be IPO Ready AI
              </Text>
            </View>
            <PressableScale onPress={() => leave("skip")} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("brief.skip")} style={styles.skip}>
              <Text variant="label" style={{ color: "rgba(255,255,255,0.8)" }}>
                {t("brief.skip")}
              </Text>
            </PressableScale>
          </View>
          <Animated.View entering={FadeInDown.duration(380)}>
            <Text variant="caption" style={{ color: palette.gold, marginTop: 18, letterSpacing: 0.4 }}>
              {dateLine}
            </Text>
            <Text variant="display" style={styles.hello} accessibilityRole="header">
              {name ? t("brief.hello", { greeting, name }) : greeting}
            </Text>
            <Text variant="body" style={{ color: "rgba(255,255,255,0.75)", marginTop: 6, lineHeight: 22 }}>
              {business && realSector ? t("brief.subBusiness", { sector: sectorLabel(t, realSector) }) : t("brief.subInvestor")}
            </Text>
          </Animated.View>
        </View>

        {/* Today in numbers */}
        <Animated.View entering={FadeInDown.delay(80).duration(380)} style={[styles.stats, { marginHorizontal: 16 }]}>
          <StatCard value={ipos.data?.open.length} label={t("brief.stat.open")} icon="flash-outline" tone={colors.gain} />
          <StatCard value={ipos.data?.upcoming.length} label={t("brief.stat.upcoming")} icon="time-outline" tone={palette.discOrange} />
          <StatCard value={news.data?.length} label={t("brief.stat.news")} icon="newspaper-outline" tone={colors.brand} />
        </Animated.View>

        <View style={{ paddingHorizontal: 16, gap: 22, marginTop: 20 }}>
          {/* Stories */}
          {/* The ring opens the stories itself, so it sits beside (not inside) the pressable text */}
          <View style={[styles.storyCard, { borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
            <StoryRing size={58}>
              <AiBrandMark size={40} />
            </StoryRing>
            <PressableScale onPress={() => go("/stories")} accessibilityRole="button" style={styles.storyText}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="title">{t("brief.stories")}</Text>
                <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                  {t("brief.storiesSub")}
                </Text>
              </View>
              <Ionicons name="play-circle" size={30} color={colors.brand} />
            </PressableScale>
          </View>

          {/* Top news */}
          <View style={{ gap: 10 }}>
            <SectionTitle text={t("brief.news")} />
            {news.isLoading ? (
              <Skeleton height={140} />
            ) : todayNews.length ? (
              <View style={[styles.list, { borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
                {todayNews.map((n, i) => (
                  <PressableScale key={n.id} onPress={() => go(`/news-story?id=${encodeURIComponent(n.id)}`)} accessibilityRole="link" style={[styles.newsRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null]}>
                    <Text variant="caption" color="brand" style={styles.newsNum} numeric>
                      {String(i + 1).padStart(2, "0")}
                    </Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="bodySm" numberOfLines={2} style={{ fontWeight: "600", lineHeight: 20 }}>
                        {n.title}
                      </Text>
                      <Text variant="caption" color="textFaint" numberOfLines={1} style={{ marginTop: 2 }}>
                        {n.source} · {shortAgo(n.publishedAt, now, t)}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </View>
            ) : (
              <Text variant="bodySm" color="textMuted">
                {t("brief.newsEmpty")}
              </Text>
            )}
          </View>

          {/* IPOs */}
          <View style={{ gap: 10 }}>
            <SectionTitle text={realSector ? t("brief.ipos") : t("brief.iposAll")} />
            {ipos.isLoading ? (
              <Skeleton height={44} />
            ) : iposList.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {iposList.map((ipo) => (
                  <PressableScale key={ipo.slug} onPress={() => go(`/ipo/${ipo.slug}`)} style={[styles.ipoChip, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                    <View style={[styles.dot, { backgroundColor: ipo.status === "open" ? colors.gain : palette.discOrange }]} />
                    <Text variant="label" numberOfLines={1} style={{ maxWidth: 180 }}>
                      {(ipo.display_name || ipo.name).replace(/\s+(Ltd\.?|Limited)$/i, "")}
                    </Text>
                  </PressableScale>
                ))}
              </ScrollView>
            ) : (
              <Text variant="bodySm" color="textMuted">
                {t("brief.iposEmpty")}
              </Text>
            )}
          </View>

          {/* Guides */}
          <View style={{ gap: 10 }}>
            <SectionTitle text={t("brief.guides")} />
            <View style={styles.guides}>
              {guides.map((g) => (
                <PressableScale key={g.path} onPress={() => go(g.path)} accessibilityRole="button" style={[styles.guide, { borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={[styles.guideIcon, { backgroundColor: colors.brandSoft }]}>
                    <Ionicons name={g.icon} size={18} color={colors.brand} />
                  </View>
                  <Text variant="label" numberOfLines={2}>
                    {t(g.title)}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {t(g.sub)}
                  </Text>
                </PressableScale>
              ))}
            </View>
          </View>

          <View style={[styles.daily, { borderColor: colors.border, borderRadius: radius.md }]}>
            <Ionicons name="sunny-outline" size={18} color={colors.textMuted} />
            <Text variant="bodySm" style={{ flex: 1 }}>
              {t("brief.daily")}
            </Text>
            <Switch value={daily} onValueChange={toggleDaily} trackColor={{ true: colors.brand, false: colors.borderStrong }} thumbColor="#FFFFFF" {...({ activeThumbColor: "#FFFFFF" } as object)} accessibilityLabel={t("brief.daily")} />
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <Button title={business ? t("brief.open") : t("brief.openInvestor")} variant="dark" size="lg" fullWidth iconRight="arrow-forward" onPress={() => leave("open")} />
      </View>
    </View>
  );
}

function SectionTitle({ text }: { text: string }) {
  return <Text variant="overline" color="textMuted">{text}</Text>;
}

function StatCard({ value, label, icon, tone }: { value: number | undefined; label: string; icon: keyof typeof Ionicons.glyphMap; tone: string }) {
  const { colors, radius, shadow } = useTheme();
  return (
    <View style={[styles.stat, shadow.card, { borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Ionicons name={icon} size={16} color={tone} />
      <Text variant="numMd" numeric>
        {value ?? "–"}
      </Text>
      <Text variant="caption" color="textMuted" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 48, overflow: "hidden" },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  agentPill: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)" },
  skip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)" },
  hello: { color: "#FFFFFF", fontSize: 30, lineHeight: 37, marginTop: 4 },
  stats: { flexDirection: "row", gap: 10, marginTop: -30 },
  stat: { flex: 1, padding: 12, gap: 4, borderWidth: StyleSheet.hairlineWidth },
  storyCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  storyText: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  list: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  newsRow: { flexDirection: "row", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  newsNum: { width: 22, flexShrink: 0, marginTop: 2, fontWeight: "700" },
  ipoChip: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  guides: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  guide: { width: "47%", flexGrow: 1, padding: 12, gap: 6, borderWidth: StyleSheet.hairlineWidth },
  guideIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  daily: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
