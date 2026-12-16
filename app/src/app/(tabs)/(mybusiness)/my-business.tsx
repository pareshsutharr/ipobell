// My business dashboard — Version 2, in the order an owner asks: did we make money, what changed and what should I
// check, are we at our targets, how the months compare, what a year looks like, and a report to send.
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, View, type ScrollViewInstance } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { MoneyBars, Ring, Sparkline, TrendChart, type Point } from "@/features/business/components/KpiCharts";
import { NumberField } from "@/features/business/components/Fields";
import { ActionGrid, CardHeading, SectionTitle, useIndustryColors, type Action } from "@/features/business/components/DashboardParts";
import { briefing, streakOf, trendsFor } from "@/features/business/analysis";
import { BriefingCard, TrendsCard, WatchCard, WhatIfCard } from "@/features/business/components/OwnerCards";
import { DashboardHeader, QuickRow } from "@/features/business/components/DashboardTop";
import { Welcome } from "@/features/business/components/Welcome";
import { ReminderCard } from "@/features/business/components/ReminderCard";
import { BenchmarkCard } from "@/features/business/components/BenchmarkCard";
import { useBenchmarks } from "@/features/business/useBenchmarks";
import { ReportCard } from "@/features/business/components/ReportCard";
import { CompanyList } from "@/features/business/components/CompanyList";
import { HeroBox } from "@/features/business/components/HeroBox";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { industryOf } from "@/features/business/industries";
import { CAPACITY, capacityUse, changeOf, exampleMonths, formatKpi, KPI_SETS, MONEY, moneyOf, monthKey, monthLabel, say, shiftMonth, type Change, type Kpi, type Months } from "@/features/business/kpi";
import { highlightsFor, insightsFor, lakhText, moneySummary, reportText, targetStatus, yearView } from "@/features/business/owner";
import { useDriveSync, useKpiData, useLogo, useTargets, useWatched } from "@/features/business/useKpi";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { InstallAppCard } from "@/features/shell/components/InstallAppCard";
import { IndustryStory } from "@/features/stories/IndustryStory";
import { dateShort } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

const SPAN = 6;

const valueIn = (kpi: Kpi, months: Months, key: string) => (months[key] ? kpi.value(months[key], months[shiftMonth(key, -1)] ?? null) : null);

export default function DashboardScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { ready, selection, months: saved, companies, company, switchCompany, removeCompany, reload } = useKpiData();
  const syncProblem = useDriveSync(company.id, selection?.industry, reload);
  const { targets, saveTarget } = useTargets(company.id, selection?.industry);
  const lastFullMonth = shiftMonth(monthKey(new Date()), -1);
  const [picked, setPicked] = useState<string | null>(null);
  const [chartKey, setChartKey] = useState<string | null>(null);
  const [targetText, setTargetText] = useState<{ key: string; text: string; value: number | null } | null>(null);
  const [example, setExample] = useState(false);

  const [exampleIndustry, setExampleIndustry] = useState<string | null>(null);
  const industryKey = (example ? exampleIndustry : null) ?? selection?.industry ?? "manufacturing";
  const industry = industryOf(industryKey);
  const set = KPI_SETS[industryKey];
  const benchmarks = useBenchmarks(industryKey);
  const look = useIndustryColors(industryKey);
  // where each section starts, for the jump bar
  const scroller = useRef<ScrollViewInstance>(null);
  const places = useRef<Record<string, number>>({});
  // only this month is open to start with; the rest is one tap away
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => setOpened((o) => ({ ...o, [key]: !o[key] }));
  const showSection = (key: string) => {
    setOpened((o) => ({ ...o, [key]: true }));
    // after the section has been drawn
    setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, (places.current[key] ?? 0) - 6), animated: true }), 60);
  };
  // coming back from the questions or another screen always starts at the top, never half way down
  useFocusEffect(
    useCallback(() => {
      scroller.current?.scrollTo({ y: 0, animated: false });
    }, []),
  );
  const { logo } = useLogo(company.id);
  const watching = useWatched(company.id, selection?.industry);
  const [exampleWatched, setExampleWatched] = useState<string[]>([]);
  const capacity = CAPACITY[industryKey];
  const labels = { incomeLabel: say(t, MONEY[industryKey].incomeLabel), costLabel: say(t, MONEY[industryKey].costLabel) };
  const industryLabel = say(t, industry?.label ?? "");
  const months = example ? exampleMonths(industryKey, lastFullMonth) : saved;
  const hasData = Object.keys(months).length > 0;
  const month = picked ?? Object.keys(months).sort().reverse()[0] ?? lastFullMonth;
  const thisMonth = monthKey(new Date());
  const mine = example ? {} : targets;

  const trendOf = (kpi: Kpi): Point[] => Array.from({ length: SPAN }, (_, i) => shiftMonth(month, i - SPAN + 1)).map((m) => ({ month: m, value: valueIn(kpi, months, m) }));
  const cards = set.kpis.map((kpi) => {
    const now = valueIn(kpi, months, month);
    return { kpi, now, change: changeOf(now, valueIn(kpi, months, shiftMonth(month, -1)), kpi, t), trend: trendOf(kpi), target: targetStatus(now, mine[kpi.key], kpi, t) };
  });
  const chart = cards.find((c) => c.kpi.key === chartKey) ?? cards[0];
  const summary = moneySummary(industryKey, months, month);
  const use = capacityUse(industryKey, months[month]);
  const insights = insightsFor(industryKey, months, month, t);
  const watch = insights.filter((i) => !i.good);
  const improved = insights.filter((i) => i.good);
  const year = yearView(industryKey, months, month);
  const highlights = highlightsFor(industryKey, months, month, t);
  const targeted = cards.filter((c) => c.target);
  const score = [
    ...(insights.length ? [{ icon: "arrow-up-circle" as const, text: t("myBusiness.dash.better", { n: improved.length }), color: palette.gainBright }, { icon: "alert-circle" as const, text: t("myBusiness.dash.toCheck", { n: watch.length }), color: watch.length ? palette.lossBright : palette.gainBright }] : []),
    ...(targeted.length ? [{ icon: "flag" as const, text: t("myBusiness.dash.onTarget", { met: targeted.filter((c) => c.target?.met).length, n: targeted.length }), color: look.glow }] : []),
  ];
  const money = Array.from({ length: SPAN }, (_, i) => shiftMonth(month, i - SPAN + 1)).map((m) => ({ month: m, ...moneyOf(industryKey, months[m]) }));
  const earliest = Object.keys(saved).sort()[0] ?? month;

  /** Forget what was being looked at when another company comes on screen. */
  const fresh = () => {
    setPicked(null);
    setChartKey(null);
    setTargetText(null);
    setExample(false);
    setExampleIndustry(null);
  };
  const companyList = (
    <CompanyList
      companies={companies}
      active={company}
      onSwitch={(id) => { fresh(); void switchCompany(id).catch(() => undefined); }}
      onAdd={() => router.push({ pathname: "/business-setup", params: { add: "1" } })}
      onDelete={(id) => { fresh(); void removeCompany(id).catch(() => undefined); }}
    />
  );

  const ask = (m?: string) => router.push({ pathname: "/business-setup", params: m ? { month: m } : {} });
  const edit = () => router.push({ pathname: "/business-setup", params: { month, edit: "1" } });
  const given = set.inputs.filter((i) => months[month]?.[i.key] !== undefined).length;
  const waiting = months[month]?.receivables;
  const waitingDays = cards.find((c) => c.kpi.key === "collectionDays")?.now ?? null;
  const share = () => void Share.share({ message: reportText(industryKey, selection ? `${industryLabel} (${say(t, selection.category)})` : industryLabel, months, month, mine, t) }).catch(() => undefined);

  const tone = (c: Change | null) => (c?.good === true ? colors.gain : c?.good === false ? colors.loss : colors.textMuted);
  const toneBg = (c: Change | null) => (c?.good === true ? colors.gainSoft : c?.good === false ? colors.lossSoft : colors.surfaceAlt);

  const heading = (icon: keyof typeof Ionicons.glyphMap, title: string, note?: string) => <CardHeading icon={icon} title={title} note={note} accent={look.accent} soft={look.soft} />;

  const actions: Action[] = [
    { icon: saved[month] ? "create-outline" : "add-circle-outline", title: saved[month] ? t("myBusiness.dash.editFigures") : t("myBusiness.dash.addFigures"), hint: monthLabel(month, false, t), onPress: () => (saved[month] ? edit() : ask(month)) },
    { icon: "cloud-upload-outline", title: t("myBusiness.dash.fileDrive"), hint: t("myBusiness.dash.fileDriveHint"), onPress: () => router.push("/business-import") },
    { icon: "time-outline", title: t("myBusiness.dash.earlier"), hint: monthLabel(shiftMonth(earliest, -1), false, t), onPress: () => ask(shiftMonth(earliest, -1)) },
    { icon: "chatbubble-ellipses-outline", title: t("myBusiness.dash.textSummary"), hint: t("myBusiness.dash.sendMessage"), onPress: share },
    { icon: "business-outline", title: t("myBusiness.dash.changeIndustry"), hint: industryLabel, onPress: () => router.push("/business/industry") },
    { icon: "call-outline", title: t("myBusiness.dash.advisor"), hint: t("myBusiness.dash.advisorHint"), onPress: () => router.push("/business/book-call") },
  ];

  return (
    <Screen>
      {ready && hasData ? (
        <DashboardHeader
          company={example || !selection ? t("myBusiness.dash.example") : company.name}
          detail={t("myBusiness.dash.figuresFor", { detail: example || !selection ? industryLabel : say(t, selection.category), month: monthLabel(month, false, t) })}
          industry={industryKey}
          logo={example ? null : logo}
        />
      ) : (
        <PageHeader noBack title={t("myBusiness.dash.title")} subtitle={companies.length > 1 ? company.name : t("myBusiness.dash.subtitle")} />
      )}
      <ScrollView key={`${company.id}:${example ? exampleIndustry : "own"}:${hasData}`} ref={scroller} contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <InstallAppCard flush />
        <IndustryStory />
        {ready && companies.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {companies.map((c) => {
              const on = c.id === company.id;
              return (
                <PressableScale key={c.id} onPress={() => { if (!on) { fresh(); void switchCompany(c.id).catch(() => undefined); } }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t("myBusiness.company.show", { name: c.name })} style={[styles.sample, { borderRadius: 999, borderColor: on ? colors.text : colors.border, backgroundColor: on ? colors.surfaceAlt : colors.surface }]}>
                  <IndustryLogo industry={c.selection?.industry} size={22} />
                  <Text variant="label">{c.name}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : null}
        {!ready ? null : !hasData ? (
          <>
            <Welcome
              onStart={(chosen) => router.push({ pathname: "/business-setup", params: chosen ? { industry: chosen } : {} })}
              onExample={(chosen) => { setExampleIndustry(chosen); setExample(true); setPicked(null); }}
              onUpload={() => router.push("/business-import")}
            />
            {companies.length > 1 || selection ? companyList : null}
          </>
        ) : (
          <>
            {example ? (
              <Card variant="alt" style={{ gap: 8 }}>
                <Text variant="bodySm">{t("myBusiness.dash.madeUp")}</Text>
                <Button title={t("myBusiness.dash.useOwn")} iconRight="arrow-forward" onPress={() => { setExample(false); setPicked(null); ask(); }} />
              </Card>
            ) : null}

            {syncProblem && !example ? (
              <PressableScale onPress={() => router.push("/business-import")} accessibilityRole="button" style={[styles.nudge, { backgroundColor: colors.lossSoft, borderRadius: radius.md }]}>
                <Ionicons name="cloud-offline-outline" size={18} color={colors.loss} />
                <Text variant="caption" style={{ flex: 1 }}>
                  {t("myBusiness.dash.syncProblem", { problem: say(t, syncProblem) })}
                </Text>
              </PressableScale>
            ) : null}

            {!example && !saved[lastFullMonth] ? (
              <PressableScale onPress={() => { setPicked(null); ask(lastFullMonth); }} accessibilityRole="button" style={[styles.nudge, { backgroundColor: look.soft, borderRadius: radius.md }]}>
                <Ionicons name="calendar-outline" size={20} color={look.accent} />
                <View style={{ flex: 1 }}>
                  <Text variant="title">{t("myBusiness.dash.due", { month: monthLabel(lastFullMonth, false, t) })}</Text>
                  <Text variant="caption" color="textMuted">
                    {t("myBusiness.dash.dueHint")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            ) : null}

            <HeroBox
              industry={industryKey}
              business={example || !selection ? industryLabel : company.name}
              example={example}
              month={month}
              canGoNext={month < thisMonth}
              onPrevious={() => setPicked(shiftMonth(month, -1))}
              onNext={() => setPicked(shiftMonth(month, 1))}
              onSelect={setPicked}
              summary={summary}
              trend={money.map((m) => ({ month: m.month, value: m.income !== null && m.cost !== null ? m.income - m.cost : null }))}
              incomeLabel={labels.incomeLabel}
              costLabel={labels.costLabel}
              score={score}
              logo={example ? null : logo}
            />

            {!example ? (
              <QuickRow
                accent={look.accent}
                soft={look.soft}
                items={[
                  { icon: saved[month] ? "create-outline" : "add", label: t("myBusiness.dash.update"), onPress: () => (saved[month] ? edit() : ask(month)) },
                  { icon: "cloud-upload-outline", label: t("myBusiness.dash.upload"), onPress: () => router.push("/business-import") },
                  { icon: "document-text-outline", label: t("myBusiness.dash.report"), onPress: () => showSection("report") },
                  { icon: "call-outline", label: t("myBusiness.dash.advisorShort"), onPress: () => router.push("/business/book-call") },
                ]}
              />
            ) : null}

            <BriefingCard lines={briefing(industryKey, months, month, mine, t)} streak={streakOf(months)} accent={look.accent} soft={look.soft} />

            <WatchCard
              all={cards.map((c) => ({ kpi: c.kpi, now: c.now, change: c.change, trend: c.trend }))}
              chosen={example ? exampleWatched : watching.watched}
              onToggle={(k) => (example ? setExampleWatched((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k])) : watching.toggle(k))}
              accent={look.accent}
              soft={look.soft}
            />

            {!example && months[month] && given < set.inputs.length ? (
              <PressableScale onPress={() => router.push({ pathname: "/business-missing", params: { months: month } })} accessibilityRole="button" style={[styles.nudge, { backgroundColor: colors.warningSoft, borderRadius: radius.md }]}>
                <Ionicons name="create-outline" size={18} color={colors.warning} />
                <Text variant="bodySm" style={{ flex: 1 }}>
                  {t(set.inputs.length - given === 1 ? "myBusiness.dash.unansweredOne" : "myBusiness.dash.unansweredMany", { n: set.inputs.length - given })}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </PressableScale>
            ) : null}

            <SectionTitle accent={look.accent} title={t("myBusiness.dash.thisMonth", { noun: say(t, look.noun) })} subtitle={t("myBusiness.dash.thisMonthSub")} onLayout={(e) => { places.current.month = e.nativeEvent.layout.y; }} />

            {/* The beds, rooms or units themselves, not only the percentage */}
            {use && capacity ? (
              <Card style={{ gap: 10 }}>
                {heading("speedometer", say(t, capacity.title), `${use.percent.toFixed(0)}% ${say(t, capacity.usedWord)}`)}
                <View style={styles.heroStats}>
                  {[
                    { label: t("myBusiness.cap.total", { unit: say(t, capacity.unit) }), value: use.total },
                    { label: say(t, capacity.usedWord), value: use.used },
                    { label: say(t, capacity.freeWord), value: use.free },
                  ].map((s) => (
                    <View key={s.label} style={{ flex: 1 }}>
                      <Text variant="h2" numeric>
                        {s.value.toLocaleString("en-IN")}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {s.label.charAt(0).toUpperCase() + s.label.slice(1)}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.surfaceAlt, overflow: "hidden" }}>
                  <View style={{ width: `${Math.min(100, use.percent)}%`, height: "100%", backgroundColor: look.accent, borderRadius: 5 }} />
                </View>
              </Card>
            ) : null}

            {/* 2. What changed, and what to check */}
            {insights.length === 0 ? (
              <Card variant="alt" style={{ gap: 4 }}>
                <Text variant="title">{t("myBusiness.dash.whatChanged")}</Text>
                <Text variant="bodySm" color="textMuted">
                  {t("myBusiness.dash.addBefore")}
                </Text>
              </Card>
            ) : null}
            {insights.length > 0 ? (
              <Card style={{ gap: 12 }}>
                {heading("pulse", t("myBusiness.dash.whatChanged"), t("myBusiness.dash.changedNote", { better: improved.length, check: watch.length }))}
                {insights.map((i) => (
                  <View key={i.key} style={styles.insight}>
                    <Ionicons name={i.good ? "checkmark-circle" : "alert-circle"} size={20} color={i.good ? colors.gain : colors.loss} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text variant="bodySm">{i.text}</Text>
                      {i.check ? (
                        <Text variant="caption" color="textMuted">
                          {t("myBusiness.dash.check", { text: i.check })}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}

            <SectionTitle accent={look.accent} open={Boolean(opened.analyse)} onPress={() => toggle("analyse")} title={t("myBusiness.dash.analyse")} subtitle={t("myBusiness.dash.analyseSub")} onLayout={(e) => { places.current.analyse = e.nativeEvent.layout.y; }} />
            {opened.analyse ? (
              <>
                <TrendsCard trends={trendsFor(industryKey, months, month, t)} accent={look.accent} soft={look.soft} />
                <WhatIfCard income={moneyOf(industryKey, months[month]).income} cost={moneyOf(industryKey, months[month]).cost} incomeLabel={labels.incomeLabel} costLabel={labels.costLabel} accent={look.accent} soft={look.soft} />
              </>
            ) : null}

            <SectionTitle accent={look.accent} open={Boolean(opened.measures)} onPress={() => toggle("measures")} title={t("myBusiness.dash.measures")} subtitle={t("myBusiness.dash.measuresSub")} onLayout={(e) => { places.current.measures = e.nativeEvent.layout.y; }} />
            {opened.measures ? (
              <>

            {/* Against other businesses in the industry */}
            <BenchmarkCard accent={look.accent} benchmarks={benchmarks} measures={cards.map((c) => ({ kpi: c.kpi, now: c.now }))} />

            {/* 3. The measures, against the owner's targets */}
            <View style={styles.grid}>
              {cards.map((c) => (
                <PressableScale key={c.kpi.key} onPress={() => { setChartKey(c.kpi.key); setTargetText(null); }} accessibilityRole="button" accessibilityState={{ selected: chart.kpi.key === c.kpi.key }} accessibilityLabel={`${say(t, c.kpi.label)}: ${formatKpi(c.now, c.kpi.unit)}`} style={[styles.tile, { borderRadius: radius.md, borderColor: chart.kpi.key === c.kpi.key ? look.accent : colors.border, borderWidth: chart.kpi.key === c.kpi.key ? 2 : 1, backgroundColor: colors.surface }]}>
                  <Text variant="caption" color="textMuted" numberOfLines={2} style={{ minHeight: 34 }}>
                    {say(t, c.kpi.label)}
                  </Text>
                  {c.kpi.unit === "percent" ? (
                    <View style={{ alignItems: "center" }}>
                      <Ring percent={c.now} color={c.change?.good === false ? colors.loss : look.accent} track={colors.surfaceAlt}>
                        <Text variant="title" numeric>
                          {formatKpi(c.now, c.kpi.unit)}
                        </Text>
                      </Ring>
                    </View>
                  ) : (
                    <>
                      <Text variant="h2" numeric numberOfLines={1} adjustsFontSizeToFit color={c.now === null ? "textFaint" : "text"}>
                        {formatKpi(c.now, c.kpi.unit)}
                      </Text>
                      {c.now === null ? (
                        <Text variant="caption" color="textFaint">
                          {t("myBusiness.dash.notGiven")}
                        </Text>
                      ) : (
                        <Sparkline points={c.trend} color={look.accent} />
                      )}
                    </>
                  )}
                  {c.change ? (
                    <View style={[styles.pill, { backgroundColor: toneBg(c.change) }]}>
                      {c.change.direction !== "same" ? <Ionicons name={c.change.direction === "up" ? "arrow-up" : "arrow-down"} size={12} color={tone(c.change)} /> : null}
                      <Text variant="caption" color={tone(c.change)} weight="semibold">
                        {c.change.text}
                      </Text>
                    </View>
                  ) : null}
                  {c.target ? (
                    <Text variant="caption" color={c.target.met ? "gain" : "textMuted"}>
                      {c.target.text}
                    </Text>
                  ) : null}
                </PressableScale>
              ))}
            </View>

            <Card style={{ gap: 12 }}>
              {heading("trending-up", say(t, chart.kpi.label), t("myBusiness.dash.tapMonth"))}
              <TrendChart color={look.accent} points={chart.trend} unit={chart.kpi.unit} selected={month} onSelect={setPicked} />
              <Text variant="caption" color="textFaint">
                {t("myBusiness.dash.how", { how: say(t, chart.kpi.how) })}
              </Text>
              {!example ? (
                <View style={{ gap: 8 }}>
                  <Text variant="label">{t("myBusiness.dash.myTarget")}</Text>
                  <NumberField
                    key={chart.kpi.key}
                    value={targetText?.key === chart.kpi.key ? targetText.text : targets[chart.kpi.key] !== undefined ? String(targets[chart.kpi.key]) : ""}
                    onChange={(text, value) => setTargetText({ key: chart.kpi.key, text, value })}
                    prefix={chart.kpi.unit === "rupees" || chart.kpi.unit === "lakh" ? "₹" : ""}
                    suffix={chart.kpi.unit === "percent" ? "%" : chart.kpi.unit === "lakh" ? t("myBusiness.dash.lakh") : chart.kpi.unit === "times" ? "×" : ""}
                    placeholder={t("myBusiness.dash.aiming")}
                  />
                  {targetText?.key === chart.kpi.key ? (
                    <Button title={targetText.value === null ? t("myBusiness.dash.removeTarget") : t("myBusiness.dash.saveTarget")} variant="secondary" onPress={() => { void saveTarget(chart.kpi.key, targetText.value).catch(() => undefined); setTargetText(null); }} />
                  ) : null}
                </View>
              ) : null}
            </Card>

              </>
            ) : null}

            <SectionTitle accent={look.accent} open={Boolean(opened.money)} onPress={() => toggle("money")} title={t("myBusiness.group.money")} subtitle={t("myBusiness.dash.moneySub")} onLayout={(e) => { places.current.money = e.nativeEvent.layout.y; }} />
            {opened.money ? (
              <>
            {highlights.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {highlights.map((h) => (
                  <View key={h.label} style={[styles.highlight, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg }]}>
                    <Ionicons name={h.icon} size={18} color={look.accent} />
                    <Text variant="numMd" numeric>
                      {h.value}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {h.label}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            ) : null}


            {/* 4. Month against month */}
            {waiting !== undefined ? (
              <Card style={{ gap: 4 }}>
                {heading("hourglass", t("myBusiness.dash.waiting"))}
                <Text variant="h1" numeric>
                  {lakhText(waiting)}
                </Text>
                {waitingDays !== null ? (
                  <Text variant="bodySm" color="textMuted">
                    {t("myBusiness.dash.waitingDays", { days: waitingDays.toFixed(0), income: labels.incomeLabel.toLowerCase() })}
                  </Text>
                ) : null}
              </Card>
            ) : null}
            <Card style={{ gap: 12 }}>
              {heading("bar-chart", t("myBusiness.dash.inAndOut", { income: labels.incomeLabel, cost: labels.costLabel.toLowerCase() }))}
              <MoneyBars months={money} selected={month} onSelect={setPicked} incomeLabel={labels.incomeLabel} costLabel={labels.costLabel} />
            </Card>

            {/* 5. The year, which is how an IPO looks at a company */}
            {year.months > 0 ? (
              <Card style={{ gap: 10 }}>
                {heading("rocket", t("myBusiness.dash.towardsIpo"))}
                <Text variant="caption" color="textMuted">
                  {t(year.months === 1 ? "myBusiness.dash.fullYearsOne" : "myBusiness.dash.fullYearsMany", { n: year.months })}
                </Text>
                <View style={styles.heroStats}>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color="textMuted">
                      {t("myBusiness.dash.aYear", { income: labels.incomeLabel })}
                    </Text>
                    <Text variant="h2" numeric>
                      {lakhText(year.yearlyIncome)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color="textMuted">
                      {t("myBusiness.dash.leftOverYear")}
                    </Text>
                    <Text variant="h2" numeric color={(year.yearlyProfit ?? 0) < 0 ? "loss" : "text"}>
                      {lakhText(year.yearlyProfit)}
                    </Text>
                  </View>
                </View>
                <Text variant="caption" color="textFaint">
                  {t("myBusiness.dash.projection")}
                </Text>
                <Button title={t("myBusiness.dash.eligibility")} icon="git-compare-outline" variant="secondary" onPress={() => router.push("/business/eligibility")} />
              </Card>
            ) : null}

              </>
            ) : null}

            <SectionTitle accent={look.accent} open={Boolean(opened.report)} onPress={() => toggle("report")} title={t("myBusiness.dash.yourReport")} subtitle={t("myBusiness.dash.yourReportSub")} onLayout={(e) => { places.current.report = e.nativeEvent.layout.y; }} />
            {opened.report ? (
              <>

            <ReportCard
              companyId={company.id}
              report={{
                industry: industryKey,
                industryLabel,
                category: example || !selection ? t("myBusiness.dash.exampleBusiness") : say(t, selection.category),
                company: example || !selection ? t("myBusiness.dash.example") : company.name,
                logo: null,
                months,
                month,
                targets: mine,
                benchmarks,
                made: dateShort(new Date().toISOString()),
                example,
              }}
            />

              </>
            ) : null}

            <SectionTitle accent={look.accent} open={Boolean(opened.manage)} onPress={() => toggle("manage")} title={t("myBusiness.dash.manage")} subtitle={t("myBusiness.dash.manageSub")} onLayout={(e) => { places.current.manage = e.nativeEvent.layout.y; }} />
            {opened.manage ? (
              <>
            {example ? (
              <Button title={t("myBusiness.dash.closeExample")} variant="secondary" onPress={() => { setExample(false); setExampleIndustry(null); setPicked(null); }} />
            ) : (
              <ActionGrid actions={actions} accent={look.accent} soft={look.soft} />
            )}
            {!example ? <ReminderCard /> : null}
            {!example ? companyList : null}
              </>
            ) : null}
          </>
        )}
        {hasData ? (
          <Text variant="caption" color="textFaint">
            {t("myBusiness.dash.foot")}
          </Text>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sample: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  nudge: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  heroStats: { flexDirection: "row", gap: 12, marginTop: 8 },
  highlight: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 3, minWidth: 128 },
  insight: { flexDirection: "row", gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, borderWidth: 1, padding: 12, gap: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 3, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
